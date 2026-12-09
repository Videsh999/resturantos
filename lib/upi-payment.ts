import type { RestaurantBillingSettings } from "@/types";

export type UpiPaymentDetails = {
  upiId: string;
  payeeName: string;
  amount: number;
  orderNumber: string | number;
};

/** Guest / captain / POS display payload resolved from restaurant billing settings. */
export type RestaurantUpiDisplaySettings = {
  enabled: boolean;
  upiId: string;
  payeeName: string;
  staticQrUrl?: string;
  bankName?: string;
  accountName?: string;
  detailsNote?: string;
};

export function isValidUpiId(value: string) {
  return /^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.-]{1,64}$/.test(value.trim());
}

/** Configured static merchant QR only — never inferred from restaurant name. */
export function resolveStaticMerchantQrUrl(configuredUrl?: string) {
  const url = configuredUrl?.trim();
  return url || undefined;
}

/**
 * Restaurant-generic UPI / payment QR settings.
 * Available whenever billing is configured (no plan/slug gate).
 * Shown at pay step only when enabled and at least one of UPI ID or uploaded QR is set.
 */
export function resolveRestaurantUpiSettings(restaurant: {
  name: string;
  billing?: RestaurantBillingSettings | null;
}): RestaurantUpiDisplaySettings {
  const billing = restaurant.billing ?? {};
  const upiId = (billing.upiId ?? "").trim();
  const staticQrUrl = resolveStaticMerchantQrUrl(billing.upiStaticQrUrl);
  const hasPaymentTarget = Boolean(upiId || staticQrUrl);
  return {
    enabled: billing.upiEnabled === true && hasPaymentTarget,
    upiId,
    payeeName: (billing.upiPayeeName ?? "").trim() || restaurant.name,
    staticQrUrl,
    bankName: billing.upiBankName?.trim() || undefined,
    accountName: billing.upiAccountName?.trim() || undefined,
    detailsNote: billing.upiDetailsNote?.trim() || undefined,
  };
}

export function buildUpiPaymentUri(details: UpiPaymentDetails) {
  if (!isValidUpiId(details.upiId)) throw new Error("A valid UPI ID is required.");
  if (!Number.isFinite(details.amount) || details.amount <= 0) throw new Error("Payment amount must be greater than zero.");
  const params = new URLSearchParams({
    pa: details.upiId.trim(),
    pn: details.payeeName.trim() || "Restaurant",
    am: details.amount.toFixed(2),
    cu: "INR",
    tn: `Order #${details.orderNumber}`,
    tr: `COUNTER-${details.orderNumber}`.slice(0, 35),
  });
  return `upi://pay?${params.toString()}`;
}
