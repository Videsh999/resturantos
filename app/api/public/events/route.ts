import { NextResponse } from "next/server";
import { isEventsGuestEnabled } from "@/lib/features";
import { restaurantService } from "@/lib/services/restaurant.service";
import { eventService } from "@/lib/services/event.service";

export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get("slug")?.trim();
  if (!slug) return NextResponse.json({ success: false, error: "Restaurant slug is required." }, { status: 400 });

  const restaurant = await restaurantService.getBySlug(slug);
  if (!restaurant || restaurant.isActive === false) {
    return NextResponse.json({ success: false, error: "Restaurant not found" }, { status: 404 });
  }
  if (!isEventsGuestEnabled(restaurant)) {
    return NextResponse.json({ success: false, error: "Events are not enabled for this restaurant." }, { status: 403 });
  }

  try {
    const events = await eventService.listPublishedUpcoming(restaurant.id);
    const data = events.map((event) => eventService.toPublicEvent(event));
    return NextResponse.json({ success: true, data }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ success: false, error: "Unable to load events." }, { status: 500 });
  }
}
