import assert from "node:assert/strict";
import test from "node:test";
import {
  computeTableTimingSummary,
  orderToServedMinutes,
  dwellMinutesForSession,
} from "../lib/analytics/table-timing";
import type { RestaurantOrder, TableSession } from "../types";

test("dwell minutes uses openedAt → closedAt for closed sessions only", () => {
  assert.equal(
    dwellMinutesForSession({
      openedAt: "2026-03-10T10:00:00.000Z",
      closedAt: "2026-03-10T10:45:00.000Z",
      status: "CLOSED",
    }),
    45,
  );
  assert.equal(
    dwellMinutesForSession({
      openedAt: "2026-03-10T10:00:00.000Z",
      status: "ACTIVE",
    }),
    null,
  );
});

test("order → served prefers SERVED event then READY", () => {
  const order = {
    createdAt: "2026-03-10T12:00:00.000Z",
    status: "SERVED",
    updatedAt: "2026-03-10T12:40:00.000Z",
    events: [
      {
        id: "1",
        type: "STATUS_CHANGED" as const,
        at: "2026-03-10T12:10:00.000Z",
        message: "ready",
        meta: { to: "READY" },
      },
      {
        id: "2",
        type: "STATUS_CHANGED" as const,
        at: "2026-03-10T12:18:00.000Z",
        message: "served",
        meta: { to: "SERVED" },
      },
    ],
  } satisfies Pick<RestaurantOrder, "createdAt" | "events" | "updatedAt" | "completedAt" | "status">;
  assert.equal(orderToServedMinutes(order), 18);
});

test("table timing summary averages dwell and service samples", () => {
  const sessions = [
    {
      openedAt: "2026-03-10T10:00:00.000Z",
      closedAt: "2026-03-10T11:00:00.000Z",
      status: "CLOSED",
    },
    {
      openedAt: "2026-03-10T12:00:00.000Z",
      closedAt: "2026-03-10T12:30:00.000Z",
      status: "CLOSED",
    },
  ] as Array<Pick<TableSession, "openedAt" | "closedAt" | "status">>;

  const orders = [
    {
      createdAt: "2026-03-10T10:05:00.000Z",
      status: "SERVED",
      updatedAt: "2026-03-10T10:25:00.000Z",
      events: [
        {
          id: "a",
          type: "STATUS_CHANGED" as const,
          at: "2026-03-10T10:25:00.000Z",
          message: "served",
          meta: { to: "SERVED" },
        },
      ],
    },
  ] as Array<Pick<RestaurantOrder, "createdAt" | "events" | "updatedAt" | "completedAt" | "status">>;

  const summary = computeTableTimingSummary(sessions, orders);
  assert.equal(summary.closedSessionCount, 2);
  assert.equal(summary.averageDwellMinutes, 45);
  assert.equal(summary.medianDwellMinutes, 45);
  assert.equal(summary.orderServiceSampleCount, 1);
  assert.equal(summary.averageOrderToServedMinutes, 20);
});
