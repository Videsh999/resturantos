import type { RestaurantOrder, TableSession } from "@/types";

export type TableTimingSummary = {
  closedSessionCount: number;
  averageDwellMinutes: number | null;
  medianDwellMinutes: number | null;
  orderServiceSampleCount: number;
  averageOrderToServedMinutes: number | null;
};

function minutesBetween(fromIso: string, toIso: string) {
  const from = new Date(fromIso).getTime();
  const to = new Date(toIso).getTime();
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return null;
  return (to - from) / 60_000;
}

function average(values: number[]) {
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function median(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[mid]!;
}

function roundMinutes(value: number | null) {
  if (value == null) return null;
  return Math.round(value * 10) / 10;
}

/** First kitchen/service milestone: SERVED preferred, else READY. */
export function orderServedAt(order: Pick<RestaurantOrder, "events" | "updatedAt" | "completedAt" | "status">) {
  const servedEvent = order.events?.find(
    (event) => event.type === "STATUS_CHANGED" && event.meta?.to === "SERVED",
  );
  if (servedEvent?.at) return servedEvent.at;
  const readyEvent = order.events?.find(
    (event) => event.type === "STATUS_CHANGED" && event.meta?.to === "READY",
  );
  if (readyEvent?.at) return readyEvent.at;
  if (["SERVED", "COMPLETED"].includes(order.status)) {
    return order.completedAt ?? order.updatedAt;
  }
  return null;
}

export function dwellMinutesForSession(session: Pick<TableSession, "openedAt" | "closedAt" | "status">) {
  if (session.status !== "CLOSED" || !session.closedAt) return null;
  return minutesBetween(session.openedAt, session.closedAt);
}

export function orderToServedMinutes(order: Pick<RestaurantOrder, "createdAt" | "events" | "updatedAt" | "completedAt" | "status">) {
  if (["CANCELLED", "REJECTED", "REFUNDED"].includes(order.status)) return null;
  const servedAt = orderServedAt(order);
  if (!servedAt) return null;
  return minutesBetween(order.createdAt, servedAt);
}

export function computeTableTimingSummary(
  sessions: Array<Pick<TableSession, "openedAt" | "closedAt" | "status">>,
  orders: Array<Pick<RestaurantOrder, "createdAt" | "events" | "updatedAt" | "completedAt" | "status">>,
): TableTimingSummary {
  const dwell = sessions
    .map(dwellMinutesForSession)
    .filter((value): value is number => value != null && value >= 0 && value < 24 * 60);
  const service = orders
    .map(orderToServedMinutes)
    .filter((value): value is number => value != null && value >= 0 && value < 24 * 60);

  return {
    closedSessionCount: dwell.length,
    averageDwellMinutes: roundMinutes(average(dwell)),
    medianDwellMinutes: roundMinutes(median(dwell)),
    orderServiceSampleCount: service.length,
    averageOrderToServedMinutes: roundMinutes(average(service)),
  };
}
