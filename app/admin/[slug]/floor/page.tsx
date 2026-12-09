import { notFound } from "next/navigation";
import FloorStatusManager from "@/components/admin/FloorStatusManager";
import { restaurantService } from "@/lib/services/restaurant.service";
import { requireRestaurantFeature } from "@/lib/feature-access";
import { tableSessionService } from "@/lib/services/table-session.service";

export const dynamic = "force-dynamic";

export default async function RestaurantFloorPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const restaurant = await restaurantService.getBySlug(slug);
  if (!restaurant || !requireRestaurantFeature(restaurant, "TABLE_MANAGEMENT").allowed) notFound();
  const orderManagementEnabled = requireRestaurantFeature(restaurant, "ORDER_MANAGEMENT").allowed;
  const posEnabled = requireRestaurantFeature(restaurant, "POS").allowed;
  const initialRows = await tableSessionService.listFloor(restaurant.id);
  return (
    <FloorStatusManager
      restaurantSlug={slug}
      currency={restaurant.currency ?? "INR"}
      initialRows={initialRows}
      orderManagementEnabled={orderManagementEnabled}
      posEnabled={posEnabled}
    />
  );
}
