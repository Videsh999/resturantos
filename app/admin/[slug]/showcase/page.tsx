import { notFound, redirect } from "next/navigation";
import ShowcaseManager from "@/components/admin/ShowcaseManager";
import { getRestaurantAdminContext } from "@/lib/auth-server";
import { restaurantService } from "@/lib/services/restaurant.service";
import { getAllRestaurantFeatures, requireRestaurantFeature } from "@/lib/feature-access";
import { showcaseService } from "@/lib/services/showcase.service";

export const dynamic = "force-dynamic";

export default async function RestaurantShowcasePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const context = await getRestaurantAdminContext();
  if (context?.role !== "RESTAURANT_ADMIN" || !context.restaurantId || context.restaurantSlug !== slug) {
    redirect("/admin/login");
  }
  const restaurant = await restaurantService.getById(context.restaurantId);
  if (!restaurant || restaurant.isActive === false || restaurant.slug !== slug) redirect("/admin/login");
  const feature = requireRestaurantFeature(restaurant, "SHOWCASE");
  if (!feature.allowed) notFound();

  const features = getAllRestaurantFeatures(restaurant);
  const showcase = await showcaseService.getOrCreate(context.restaurantId);

  return (
    <ShowcaseManager
      initialShowcase={showcase}
      initialEnabled={restaurant.showcaseSettings?.enabled === true}
      restaurantId={restaurant.id}
      mediaLibraryEnabled={features.MEDIA_LIBRARY}
    />
  );
}
