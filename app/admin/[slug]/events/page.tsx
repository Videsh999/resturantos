import { notFound, redirect } from "next/navigation";
import EventsManager from "@/components/admin/EventsManager";
import { getRestaurantAdminContext } from "@/lib/auth-server";
import { restaurantService } from "@/lib/services/restaurant.service";
import { requireRestaurantFeature } from "@/lib/feature-access";
import { eventService } from "@/lib/services/event.service";

export const dynamic = "force-dynamic";

export default async function RestaurantEventsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const context = await getRestaurantAdminContext();
  if (context?.role !== "RESTAURANT_ADMIN" || !context.restaurantId || context.restaurantSlug !== slug) {
    redirect("/admin/login");
  }
  const restaurant = await restaurantService.getById(context.restaurantId);
  if (!restaurant || restaurant.isActive === false || restaurant.slug !== slug) redirect("/admin/login");
  const feature = requireRestaurantFeature(restaurant, "EVENTS");
  if (!feature.allowed) notFound();

  const [events, bookings] = await Promise.all([
    eventService.list(context.restaurantId),
    eventService.listBookings(context.restaurantId),
  ]);

  return (
    <EventsManager
      initialEvents={events}
      initialBookings={bookings}
      initialEnabled={restaurant.eventsSettings?.enabled === true}
    />
  );
}
