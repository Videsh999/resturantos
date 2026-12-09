import { NextResponse } from "next/server";
import { requireRestaurantAdmin } from "@/lib/auth-server";
import { requireRestaurantFeature } from "@/lib/feature-access";
import { restaurantService } from "@/lib/services/restaurant.service";
import { eventService, EventServiceError } from "@/lib/services/event.service";
import { updateEventBookingPaymentSchema, updateEventBookingStatusSchema } from "@/lib/validations";

type RouteContext = { params: Promise<{ bookingId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const { admin, error } = await requireRestaurantAdmin();
  if (error) return error;
  const restaurant = await restaurantService.getById(admin.restaurantId);
  if (!restaurant) return NextResponse.json({ success: false, error: "Restaurant not found" }, { status: 404 });
  const feature = requireRestaurantFeature(restaurant, "EVENTS");
  if (!feature.allowed) return NextResponse.json({ success: false, error: feature.reason }, { status: 403 });

  const { bookingId } = await context.params;
  try {
    const body = await request.json();
    if (body && typeof body === "object" && "paymentStatus" in body) {
      const input = updateEventBookingPaymentSchema.parse(body);
      const updated = await eventService.updateBookingPaymentStatus(
        admin.restaurantId,
        bookingId,
        input.paymentStatus,
        input.paymentProviderRef,
      );
      if (!updated) return NextResponse.json({ success: false, error: "Booking not found" }, { status: 404 });
      return NextResponse.json({ success: true, data: updated }, { headers: { "Cache-Control": "no-store" } });
    }

    const { status } = updateEventBookingStatusSchema.parse(body);
    const updated = await eventService.updateBookingStatus(admin.restaurantId, bookingId, status);
    if (!updated) return NextResponse.json({ success: false, error: "Booking not found" }, { status: 404 });
    return NextResponse.json({ success: true, data: updated }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const validation = err && typeof err === "object" && "issues" in err;
    return NextResponse.json(
      {
        success: false,
        error: validation
          ? "Invalid booking update."
          : err instanceof EventServiceError
            ? err.message
            : "Unable to update booking.",
      },
      {
        status: validation ? 400 : err instanceof EventServiceError ? err.statusCode : 500,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
