import { redirect } from "next/navigation";
import { requireRestaurantAdmin } from "@/lib/auth-server";
import { restaurantService } from "@/lib/services/restaurant.service";
import PaymentsQrSettingsForm from "@/components/admin/PaymentsQrSettingsForm";

export const dynamic = "force-dynamic";

export default async function AdminPaymentsQrPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { admin, error } = await requireRestaurantAdmin();
  if (error || !admin?.restaurantId || !admin.restaurantSlug) {
    redirect(`/admin/login?next=/admin/${slug}/settings/payments`);
  }
  if (admin.restaurantSlug !== slug) redirect(`/admin/${admin.restaurantSlug}/settings/payments`);

  const restaurant = await restaurantService.getById(admin.restaurantId);
  if (!restaurant) redirect(`/admin/${slug}`);

  return (
    <PaymentsQrSettingsForm
      restaurantId={restaurant.id}
      restaurantName={restaurant.name}
      initialBilling={{
        currency: restaurant.currency ?? "INR",
        priceMode: "EXCLUSIVE",
        gstEnabled: false,
        gstRatePercent: 0,
        supplyType: "INTRA_STATE",
        taxLabel: "GST",
        packagingEnabled: false,
        packagingMethod: "PER_ORDER",
        packagingAmount: 0,
        serviceChargeEnabled: false,
        serviceChargeType: "PERCENT",
        serviceChargePercent: 0,
        upiEnabled: false,
        ...(restaurant.billing ?? {}),
      }}
    />
  );
}
