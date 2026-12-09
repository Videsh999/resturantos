import assert from "node:assert/strict";
import test from "node:test";
import {
  ADDON_FEATURE_KEYS,
  canManageEvents,
  canManageShowcase,
  hasRestaurantFeature,
  isEventsGuestEnabled,
  isShowcaseGuestEnabled,
  PLAN_ENTITLEMENTS,
} from "../lib/features";
import type { Restaurant, SubscriptionPlan } from "../types";

function restaurant(partial: Partial<Restaurant> = {}): Restaurant {
  return {
    id: "24-root",
    name: "24 Roots",
    slug: "24-root",
    isOpen: true,
    subscriptionEnabled: true,
    subscriptionPlan: "PRO",
    ...partial,
  };
}

test("EVENTS and SHOWCASE are add-ons off on every plan by default", () => {
  for (const plan of Object.keys(PLAN_ENTITLEMENTS) as SubscriptionPlan[]) {
    assert.equal(PLAN_ENTITLEMENTS[plan].includes("EVENTS"), false, `${plan} must not include EVENTS`);
    assert.equal(PLAN_ENTITLEMENTS[plan].includes("SHOWCASE"), false, `${plan} must not include SHOWCASE`);
    const r = restaurant({ subscriptionPlan: plan });
    assert.equal(hasRestaurantFeature(r, "EVENTS"), false);
    assert.equal(hasRestaurantFeature(r, "SHOWCASE"), false);
    assert.equal(canManageEvents(r), false);
    assert.equal(canManageShowcase(r), false);
  }
  assert.deepEqual([...ADDON_FEATURE_KEYS], ["EVENTS", "SHOWCASE"]);
});

test("guest QR Events requires Super Admin grant AND eventsSettings.enabled", () => {
  const ungranted = restaurant();
  assert.equal(isEventsGuestEnabled(ungranted), false);
  assert.equal(isEventsGuestEnabled(restaurant({ eventsSettings: { enabled: true } })), false);
  assert.equal(
    isEventsGuestEnabled(restaurant({
      featureOverrides: { EVENTS: true },
      eventsSettings: { enabled: true },
    })),
    true,
  );
  assert.equal(
    isEventsGuestEnabled(restaurant({
      featureOverrides: { EVENTS: false },
      eventsSettings: { enabled: true },
    })),
    false,
  );
});

test("guest QR Showcase requires Super Admin grant AND showcaseSettings.enabled", () => {
  const ungranted = restaurant();
  assert.equal(isShowcaseGuestEnabled(ungranted), false);
  assert.equal(isShowcaseGuestEnabled(restaurant({ showcaseSettings: { enabled: true } })), false);
  assert.equal(
    isShowcaseGuestEnabled(restaurant({
      featureOverrides: { SHOWCASE: true },
      showcaseSettings: { enabled: true },
    })),
    true,
  );
  assert.equal(
    isShowcaseGuestEnabled(restaurant({
      featureOverrides: { SHOWCASE: false },
      showcaseSettings: { enabled: true },
    })),
    false,
  );
});

test("explicit Super Admin override ON grants Events/Showcase on any plan", () => {
  for (const plan of ["STARTER", "PRO", "ENTERPRISE"] as SubscriptionPlan[]) {
    const granted = restaurant({
      subscriptionPlan: plan,
      featureOverrides: { EVENTS: true, SHOWCASE: true },
    });
    assert.equal(canManageEvents(granted), true);
    assert.equal(canManageShowcase(granted), true);
    assert.equal(isEventsGuestEnabled(granted), false);
    assert.equal(
      isEventsGuestEnabled(restaurant({
        subscriptionPlan: plan,
        featureOverrides: { EVENTS: true },
        eventsSettings: { enabled: true },
      })),
      true,
    );
  }
});
