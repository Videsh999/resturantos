import { NextResponse } from "next/server";
import { isEventsGuestEnabled } from "@/lib/features";
import { createEventBookingSchema } from "@/lib/validations";
import { restaurantService } from "@/lib/services/restaurant.service";
import { eventService, EventServiceError } from "@/lib/services/event.service";

export async function POST(request: Request) {
  try {
    const input = createEventBookingSchema.parse(await request.json());
    const restaurant = await restaurantService.getBySlug(input.slug);
    if (!restaurant || restaurant.isActive === false) {
      return NextResponse.json({ success: false, error: "Restaurant not found" }, { status: 404 });
    }
    if (!isEventsGuestEnabled(restaurant)) {
      return NextResponse.json({ success: false, error: "Events are not enabled for this restaurant." }, { status: 403 });
    }

    const booking = await eventService.createBooking(restaurant.id, input);
    return NextResponse.json(
      { success: true, data: eventService.toPublicBooking(booking) },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const validation = error && typeof error === "object" && "issues" in error;
    return NextResponse.json(
      {
        success: false,
        error: validation
          ? "Invalid booking details."
          : error instanceof EventServiceError
            ? error.message
            : "Unable to create booking.",
      },
      {
        status: validation ? 400 : error instanceof EventServiceError ? error.statusCode : 500,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
