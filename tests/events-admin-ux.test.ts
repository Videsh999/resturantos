import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { createRestaurantEventSchema, updateRestaurantEventSchema } from "../lib/validations";

test("event service allows COMPLETED → PUBLISHED / UNPUBLISHED revive path", () => {
  const source = readFileSync(new URL("../lib/services/event.service.ts", import.meta.url), "utf8");
  assert.match(source, /COMPLETED:\s*\["PUBLISHED",\s*"UNPUBLISHED"\]/);
  assert.match(source, /Update the event dates to the future before publishing again/);
  assert.match(source, /Set a future start\/end time before publishing this event/);
});

test("admin events UI selects an event and shows its registered guests inline", () => {
  const source = readFileSync(new URL("../components/admin/EventsManager.tsx", import.meta.url), "utf8");
  assert.match(source, /selectedEventId/);
  assert.match(source, /toggleEventSelection/);
  assert.match(source, /booking\.eventId === selectedEventId/);
  assert.match(source, /Registered guests/);
  assert.match(source, /View guests/);
  assert.match(source, /No one has registered for this event yet/);
});

test("guest menu Events and Surprise me FABs share equal visual weight", () => {
  const source = readFileSync(new URL("../components/customer/CustomerMenu.tsx", import.meta.url), "utf8");
  assert.match(source, /w-\[11\.75rem\] flex-col items-stretch/);
  assert.match(source, /inline-flex h-12 w-full items-center gap-2 rounded-full border border-\[var\(--customer-border\)\] bg-white pl-2 pr-3 text-sm font-semibold text-neutral-900 shadow-\[0_12px_32px_-12px_rgba\(0,0,0,0\.4\)\]/);
  const fabMatches = source.match(/inline-flex h-12 w-full items-center gap-2 rounded-full border border-\[var\(--customer-border\)\] bg-white pl-2 pr-3/g) ?? [];
  assert.equal(fabMatches.length, 2, "Events and Surprise me must use the same full-width FAB class");
  assert.doesNotMatch(source, /Menu \| Events|aria-label="Events"[^>]*>[\s\S]*?<\/nav>/);
});

test("create/update schemas accept multiple ticket categories and table packages", () => {
  const payload = {
    title: "Saturday Night",
    startsAt: new Date(Date.now() + 86400000).toISOString(),
    ticketTiers: [
      { name: "General Admission", price: 499, capacity: 100, maxPerBooking: 4 },
      { name: "Kids", price: 199, capacity: 40, maxPerBooking: 4 },
      { name: "VIP entry", price: 999, capacity: 20, maxPerBooking: 2 },
    ],
    tablePackages: [
      { name: "VIP table", price: 5000, capacity: 8, guestCount: 6 },
      { name: "Booth", price: 8000, capacity: 4, guestCount: 8 },
    ],
    publish: true,
  };

  const created = createRestaurantEventSchema.parse(payload);
  assert.equal(created.ticketTiers?.length, 3);
  assert.equal(created.tablePackages?.length, 2);

  const updated = updateRestaurantEventSchema.parse({
    ...payload,
    publish: true,
    endsAt: null,
  });
  assert.equal(updated.ticketTiers?.length, 3);
  assert.equal(updated.endsAt, null);
});
