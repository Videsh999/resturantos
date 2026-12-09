import { NextResponse } from "next/server";
import { requireRestaurantAdmin } from "@/lib/auth-server";
import { canManageEvents } from "@/lib/features";
import { restaurantService } from "@/lib/services/restaurant.service";
import { updateEventsSettingsSchema } from "@/lib/validations";

export async function GET() {
  const { admin, error } = await requireRestaurantAdmin();
  if (error) return error;
  const restaurant = await restaurantService.getById(admin.restaurantId);
  if (!restaurant) return NextResponse.json({ success: false, error: "Restaurant not found" }, { status: 404 });
  if (!canManageEvents(restaurant)) {
    return NextResponse.json({ success: false, error: "Events is not available on your plan." }, { status: 403 });
  }
  return NextResponse.json({
    success: true,
    data: {
      enabled: restaurant.eventsSettings?.enabled === true,
      entitled: true,
    },
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  try {
    const { admin, error } = await requireRestaurantAdmin();
    if (error) return error;
    const restaurant = await restaurantService.getById(admin.restaurantId);
    if (!restaurant) return NextResponse.json({ success: false, error: "Restaurant not found" }, { status: 404 });
    if (!canManageEvents(restaurant)) {
      return NextResponse.json({ success: false, error: "Events is not available on your plan." }, { status: 403 });
    }

    const input = updateEventsSettingsSchema.parse(await request.json());
    const updated = await restaurantService.update(admin.restaurantId, {
      eventsSettings: {
        ...(restaurant.eventsSettings ?? {}),
        enabled: input.enabled,
      },
    });
    if (!updated) return NextResponse.json({ success: false, error: "Restaurant not found" }, { status: 404 });

    return NextResponse.json({
      success: true,
      data: { enabled: updated.eventsSettings?.enabled === true },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const validation = err && typeof err === "object" && "issues" in err;
    return NextResponse.json(
      { success: false, error: validation ? "Invalid events setting." : "Unable to update events setting." },
      { status: validation ? 400 : 500 },
    );
  }
}
