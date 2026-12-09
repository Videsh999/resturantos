import { NextResponse } from "next/server";
import { requireRestaurantAdmin } from "@/lib/auth-server";
import { requireRestaurantFeature } from "@/lib/feature-access";
import { restaurantService } from "@/lib/services/restaurant.service";
import { eventService } from "@/lib/services/event.service";

export async function GET(request: Request) {
  const { admin, error } = await requireRestaurantAdmin();
  if (error) return error;
  const restaurant = await restaurantService.getById(admin.restaurantId);
  if (!restaurant) return NextResponse.json({ success: false, error: "Restaurant not found" }, { status: 404 });
  const feature = requireRestaurantFeature(restaurant, "EVENTS");
  if (!feature.allowed) return NextResponse.json({ success: false, error: feature.reason }, { status: 403 });

  const eventId = new URL(request.url).searchParams.get("eventId") ?? undefined;
  try {
    return NextResponse.json(
      { success: true, data: await eventService.listBookings(admin.restaurantId, eventId) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ success: false, error: "Unable to load event bookings." }, { status: 500 });
  }
}
