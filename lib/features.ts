import type { FeatureKey, Restaurant, SubscriptionPlan } from "@/types";

export const PLAN_ENTITLEMENTS: Record<SubscriptionPlan, FeatureKey[]> = {
  STARTER: [
    "VIDEO_MENU",
    "TABLE_MANAGEMENT",
    "TABLE_ORDERING",
    "ORDER_MANAGEMENT",
    "MEDIA_LIBRARY",
  ],
  PRO: [
    "VIDEO_MENU",
    "TABLE_MANAGEMENT",
    "TABLE_ORDERING",
    "ORDER_MANAGEMENT",
    "MEDIA_LIBRARY",
    "RESERVATIONS",
    "CAPTAIN_ACCESS",
    "MENU_IMPORT",
    "POS",
    "KITCHEN_DISPLAY",
    "INVENTORY",
    "CRM_LOYALTY",
  ],
  ENTERPRISE: [
    "VIDEO_MENU",
    "TABLE_MANAGEMENT",
    "TABLE_ORDERING",
    "ORDER_MANAGEMENT",
    "MEDIA_LIBRARY",
    "RESERVATIONS",
    "CAPTAIN_ACCESS",
    "WIFI",
    "CUSTOM_THEME",
    "ANALYTICS",
    "MENU_IMPORT",
    "POS",
    "KITCHEN_DISPLAY",
    "INVENTORY",
    "PROCUREMENT",
    "CRM_LOYALTY",
    "MULTI_OUTLET",
    "AI_BUSINESS_ASSISTANT",
    "AI_SALES_FORECAST",
    "AI_INVENTORY_INTELLIGENCE",
    "AI_MENU_INTELLIGENCE",
    "AI_OPERATIONAL_ALERTS",
    "HARDWARE_SIMULATOR",
    "HARDWARE_PRINTING",
    "HARDWARE_CASH_DRAWER",
    "HARDWARE_BARCODE",
    "HARDWARE_PAYMENT_TERMINAL",
    "HARDWARE_CUSTOMER_DISPLAY",
    "HARDWARE_LOCAL_CONNECTOR",
  ],
};

/** Add-on modules: off on every plan until Super Admin sets an explicit featureOverrides ON. */
export const ADDON_FEATURE_KEYS = ["EVENTS", "SHOWCASE"] as const satisfies readonly FeatureKey[];

export const DEFAULT_PLAN: SubscriptionPlan = "PRO";

export function getRestaurantPlan(restaurant: { subscriptionPlan?: SubscriptionPlan }): SubscriptionPlan {
  return restaurant.subscriptionPlan ?? DEFAULT_PLAN;
}

export function hasRestaurantFeature(
  restaurant: {
    subscriptionPlan?: SubscriptionPlan;
    subscriptionEnabled?: boolean;
    featureOverrides?: Record<string, boolean>;
  },
  featureKey: FeatureKey,
): boolean {
  if (restaurant.subscriptionEnabled === false) return false;
  const plan = restaurant.subscriptionPlan ?? DEFAULT_PLAN;
  const planFeatures = PLAN_ENTITLEMENTS[plan] ?? PLAN_ENTITLEMENTS[DEFAULT_PLAN];

  const override = restaurant.featureOverrides?.[featureKey];
  if (typeof override === "boolean") {
    return override;
  }

  return planFeatures.includes(featureKey);
}

/** Events admin tools: Super Admin add-on grant (never plan-default ON). */
export function canManageEvents(restaurant: {
  subscriptionPlan?: SubscriptionPlan;
  subscriptionEnabled?: boolean;
  featureOverrides?: Record<string, boolean>;
}): boolean {
  return hasRestaurantFeature(restaurant, "EVENTS");
}

/**
 * Guest-facing Events visibility: Super Admin add-on ON AND restaurant toggle ON.
 * Default is OFF so ordinary restaurants stay menu-only until both are enabled.
 */
export function isEventsGuestEnabled(restaurant: Pick<Restaurant, "subscriptionPlan" | "subscriptionEnabled" | "featureOverrides" | "eventsSettings">): boolean {
  return canManageEvents(restaurant) && restaurant.eventsSettings?.enabled === true;
}

/** Showcase (Gallery / About) admin tools: Super Admin add-on grant (never plan-default ON). */
export function canManageShowcase(restaurant: {
  subscriptionPlan?: SubscriptionPlan;
  subscriptionEnabled?: boolean;
  featureOverrides?: Record<string, boolean>;
}): boolean {
  return hasRestaurantFeature(restaurant, "SHOWCASE");
}

/**
 * Guest-facing Showcase visibility: Super Admin add-on ON AND restaurant toggle ON.
 * Default is OFF so ordinary restaurants stay menu-only until both are enabled.
 */
export function isShowcaseGuestEnabled(restaurant: Pick<Restaurant, "subscriptionPlan" | "subscriptionEnabled" | "featureOverrides" | "showcaseSettings">): boolean {
  return canManageShowcase(restaurant) && restaurant.showcaseSettings?.enabled === true;
}
