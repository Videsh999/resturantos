import { NextResponse } from "next/server";
import { requireRestaurantAdmin } from "@/lib/auth-server";
import { requireRestaurantFeature } from "@/lib/feature-access";
import { restaurantService } from "@/lib/services/restaurant.service";
import { eventService, EventServiceError } from "@/lib/services/event.service";
import { createRestaurantEventSchema } from "@/lib/validations";
import type { RestaurantEventStatus } from "@/types";

export async function GET(request: Request) {
  const { admin, error } = await requireRestaurantAdmin();
  if (error) return error;
  const restaurant = await restaurantService.getById(admin.restaurantId);
  if (!restaurant) return NextResponse.json({ success: false, error: "Restaurant not found" }, { status: 404 });
  const feature = requireRestaurantFeature(restaurant, "EVENTS");
  if (!feature.allowed) return NextResponse.json({ success: false, error: feature.reason }, { status: 403 });

  const statusParam = new URL(request.url).searchParams.get("status");
  const status = statusParam && ["DRAFT", "PUBLISHED", "CANCELLED", "COMPLETED"].includes(statusParam)
    ? statusParam as RestaurantEventStatus
    : undefined;

  try {
    return NextResponse.json(
      { success: true, data: await eventService.list(admin.restaurantId, status) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ success: false, error: "Unable to load events." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const { admin, error } = await requireRestaurantAdmin();
  if (error) return error;
  const restaurant = await restaurantService.getById(admin.restaurantId);
  if (!restaurant) return NextResponse.json({ success: false, error: "Restaurant not found" }, { status: 404 });
  const feature = requireRestaurantFeature(restaurant, "EVENTS");
  if (!feature.allowed) return NextResponse.json({ success: false, error: feature.reason }, { status: 403 });

  try {
    const input = createRestaurantEventSchema.parse(await request.json());
    const event = await eventService.create(admin.restaurantId, input);

    let guestMenuEnabled = restaurant.eventsSettings?.enabled === true;
    let guestMenuAutoEnabled = false;
    if (input.publish && !guestMenuEnabled) {
      const updatedRestaurant = await restaurantService.update(admin.restaurantId, {
        eventsSettings: {
          ...(restaurant.eventsSettings ?? {}),
          enabled: true,
        },
      });
      guestMenuEnabled = updatedRestaurant?.eventsSettings?.enabled === true;
      guestMenuAutoEnabled = guestMenuEnabled;
    }

    return NextResponse.json(
      {
        success: true,
        data: event,
        meta: { guestMenuEnabled, guestMenuAutoEnabled },
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    const validation = err && typeof err === "object" && "issues" in err;
    return NextResponse.json(
      {
        success: false,
        error: validation
          ? "Invalid event details."
          : err instanceof EventServiceError
            ? err.message
            : "Unable to create event.",
      },
      {
        status: validation ? 400 : err instanceof EventServiceError ? err.statusCode : 500,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
