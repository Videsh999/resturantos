import assert from "node:assert/strict";
import test from "node:test";
import {
  canManageEvents,
  canManageShowcase,
  hasRestaurantFeature,
  isEventsGuestEnabled,
  isShowcaseGuestEnabled,
} from "../lib/features";
import type { Restaurant } from "../types";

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

test("PRO plan entitles Events and Showcase for client admin without overrides", () => {
  const r = restaurant();
  assert.equal(hasRestaurantFeature(r, "EVENTS"), true);
  assert.equal(hasRestaurantFeature(r, "SHOWCASE"), true);
  assert.equal(canManageEvents(r), true);
  assert.equal(canManageShowcase(r), true);
});

test("guest QR Events requires entitlement AND eventsSettings.enabled", () => {
  const entitled = restaurant();
  assert.equal(isEventsGuestEnabled(entitled), false);
  assert.equal(isEventsGuestEnabled(restaurant({ eventsSettings: { enabled: true } })), true);
  assert.equal(
    isEventsGuestEnabled(restaurant({
      featureOverrides: { EVENTS: false },
      eventsSettings: { enabled: true },
    })),
    false,
  );
});

test("guest QR Showcase requires entitlement AND showcaseSettings.enabled", () => {
  const entitled = restaurant();
  assert.equal(isShowcaseGuestEnabled(entitled), false);
  assert.equal(isShowcaseGuestEnabled(restaurant({ showcaseSettings: { enabled: true } })), true);
  assert.equal(
    isShowcaseGuestEnabled(restaurant({
      featureOverrides: { SHOWCASE: false },
      showcaseSettings: { enabled: true },
    })),
    false,
  );
});

test("STARTER plan hides Events/Showcase unless Super Admin overrides ON", () => {
  const starter = restaurant({ subscriptionPlan: "STARTER" });
  assert.equal(canManageEvents(starter), false);
  assert.equal(canManageShowcase(starter), false);
  const granted = restaurant({
    subscriptionPlan: "STARTER",
    featureOverrides: { EVENTS: true, SHOWCASE: true },
  });
  assert.equal(canManageEvents(granted), true);
  assert.equal(canManageShowcase(granted), true);
  assert.equal(isEventsGuestEnabled(granted), false);
  assert.equal(
    isEventsGuestEnabled(restaurant({
      subscriptionPlan: "STARTER",
      featureOverrides: { EVENTS: true },
      eventsSettings: { enabled: true },
    })),
    true,
  );
});
