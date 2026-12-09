import { NextResponse } from "next/server";
import { requireRestaurantAdmin } from "@/lib/auth-server";
import { requireRestaurantFeature } from "@/lib/feature-access";
import { restaurantService } from "@/lib/services/restaurant.service";
import { eventService, EventServiceError } from "@/lib/services/event.service";
import { updateRestaurantEventSchema, updateRestaurantEventStatusSchema } from "@/lib/validations";

type RouteContext = { params: Promise<{ eventId: string }> };

async function authorize() {
  const { admin, error } = await requireRestaurantAdmin();
  if (error) return { error };
  const restaurant = await restaurantService.getById(admin.restaurantId);
  if (!restaurant) {
    return { error: NextResponse.json({ success: false, error: "Restaurant not found" }, { status: 404 }) };
  }
  const feature = requireRestaurantFeature(restaurant, "EVENTS");
  if (!feature.allowed) {
    return { error: NextResponse.json({ success: false, error: feature.reason }, { status: 403 }) };
  }
  return { admin, restaurant };
}

async function ensureGuestMenuEnabled(restaurantId: string, restaurant: Awaited<ReturnType<typeof restaurantService.getById>>) {
  if (!restaurant || restaurant.eventsSettings?.enabled === true) {
    return { guestMenuEnabled: true, guestMenuAutoEnabled: false };
  }
  const updated = await restaurantService.update(restaurantId, {
    eventsSettings: {
      ...(restaurant.eventsSettings ?? {}),
      enabled: true,
    },
  });
  const guestMenuEnabled = updated?.eventsSettings?.enabled === true;
  return { guestMenuEnabled, guestMenuAutoEnabled: guestMenuEnabled };
}

export async function GET(_request: Request, context: RouteContext) {
  const auth = await authorize();
  if ("error" in auth && auth.error) return auth.error;
  const { eventId } = await context.params;
  const event = await eventService.get(auth.admin!.restaurantId, eventId);
  if (!event) return NextResponse.json({ success: false, error: "Event not found" }, { status: 404 });
  return NextResponse.json({ success: true, data: event }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await authorize();
  if ("error" in auth && auth.error) return auth.error;
  const { eventId } = await context.params;

  try {
    const body = await request.json();
    if (body && typeof body === "object" && "status" in body && Object.keys(body).length === 1) {
      const { status } = updateRestaurantEventStatusSchema.parse(body);
      const updated = await eventService.updateStatus(auth.admin!.restaurantId, eventId, status);
      if (!updated) return NextResponse.json({ success: false, error: "Event not found" }, { status: 404 });
      const guestMeta = status === "PUBLISHED"
        ? await ensureGuestMenuEnabled(auth.admin!.restaurantId, auth.restaurant)
        : { guestMenuEnabled: auth.restaurant?.eventsSettings?.enabled === true, guestMenuAutoEnabled: false };
      return NextResponse.json({ success: true, data: updated, meta: guestMeta }, { headers: { "Cache-Control": "no-store" } });
    }

    const input = updateRestaurantEventSchema.parse(body);
    const updated = await eventService.update(auth.admin!.restaurantId, eventId, input);
    if (!updated) return NextResponse.json({ success: false, error: "Event not found" }, { status: 404 });
    const guestMeta = input.publish === true || updated.status === "PUBLISHED"
      ? await ensureGuestMenuEnabled(auth.admin!.restaurantId, auth.restaurant)
      : { guestMenuEnabled: auth.restaurant?.eventsSettings?.enabled === true, guestMenuAutoEnabled: false };
    return NextResponse.json({ success: true, data: updated, meta: guestMeta }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const validation = err && typeof err === "object" && "issues" in err;
    return NextResponse.json(
      {
        success: false,
        error: validation
          ? "Invalid event details."
          : err instanceof EventServiceError
            ? err.message
            : "Unable to update event.",
      },
      {
        status: validation ? 400 : err instanceof EventServiceError ? err.statusCode : 500,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
