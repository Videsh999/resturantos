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
