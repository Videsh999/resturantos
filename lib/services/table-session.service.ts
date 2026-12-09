import type { BillSplitMode, PaymentAuditActor, Restaurant, RestaurantOrder, RestaurantTable, TableSession } from "@/types";
import { consolidateSessionOrders, createBillAllocations } from "@/lib/consolidated-billing";
import { tableSessionRepository } from "@/lib/repositories/table-session.repository";
import { tableRepository } from "@/lib/repositories/table.repository";
import { orderRepository } from "@/lib/repositories/order.repository";
import type { FloorOpenOrder, FloorTableRow, FloorTableStatus } from "@/lib/floor-status";

export type { FloorOpenOrder, FloorTableRow, FloorTableStatus } from "@/lib/floor-status";

function toFloorOpenOrder(order: RestaurantOrder): FloorOpenOrder {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    total: Number(order.total ?? 0),
    createdAt: order.createdAt,
    paymentStatus: order.payment?.status ?? "NOT_RECORDED",
    items: (order.items ?? []).map((item) => ({
      dishNameSnapshot: item.dishNameSnapshot,
      quantity: item.quantity,
      itemTotal: Number(item.itemTotal ?? 0),
      note: item.note,
      addons: (item.addons ?? []).map((addon) => ({
        nameSnapshot: addon.nameSnapshot,
        quantity: addon.quantity,
      })),
    })),
  };
}

export class TableSessionServiceError extends Error {
  constructor(message: string, readonly statusCode = 409) { super(message); }
}

export class TableSessionService {
  findSession(restaurantId: string, sessionId: string) {
    return tableSessionRepository.findById(restaurantId, sessionId);
  }

  async billSessionId(restaurantId: string, billId: string) {
    return (await this.requireBill(restaurantId, billId)).tableSessionId;
  }
  async ensureActive(input: {
    restaurant: Pick<Restaurant, "id" | "organizationId">;
    table: RestaurantTable;
    openedBy: TableSession["openedBy"];
    guestCount?: number;
    customerReference?: string;
  }) {
    const session = await tableSessionRepository.ensureActive({
      organizationId: input.restaurant.organizationId,
      restaurantId: input.restaurant.id,
      serviceLocationId: input.table.id,
      tableNumberSnapshot: input.table.tableNumber,
      locationType: input.table.locationType ?? "TABLE",
      openedBy: input.openedBy,
      guestCount: input.guestCount,
      customerReference: input.customerReference,
      closedAt: undefined,
      closedBy: undefined,
    });
    await tableSessionRepository.attachLegacyOpenOrders(input.restaurant.id, input.table.id, session.id);
    return session;
  }

  async overview(restaurantId: string, serviceLocationId: string) {
    const session = await tableSessionRepository.findActive(restaurantId, serviceLocationId);
    if (!session) return { session: null, orders: [], bill: null };
    const [orders, bill] = await Promise.all([
      tableSessionRepository.listOrders(restaurantId, session.id),
      tableSessionRepository.latestBill(restaurantId, session.id),
    ]);
    return { session, orders, bill };
  }

  async generateBill(input: {
    restaurantId: string;
    tableSessionId: string;
    actor: PaymentAuditActor;
    tipAmount?: number;
    revise?: boolean;
  }) {
    const session = await tableSessionRepository.findById(input.restaurantId, input.tableSessionId);
    if (!session || !["ACTIVE", "BILLING", "PAYMENT_PENDING"].includes(session.status)) throw new TableSessionServiceError("Active table session not found.", 404);
    await tableSessionRepository.attachLegacyOpenOrders(input.restaurantId, session.serviceLocationId, session.id);
    const [orders, current] = await Promise.all([
      tableSessionRepository.listOrders(input.restaurantId, session.id),
      tableSessionRepository.latestBill(input.restaurantId, session.id),
    ]);
    const consolidated = consolidateSessionOrders(orders, input.tipAmount ?? current?.tipAmount ?? 0);
    if (!consolidated.orderIds.length) throw new TableSessionServiceError("No billable orders exist in this session.");
    if (current?.fingerprint === consolidated.fingerprint && current.status !== "SUPERSEDED") return current;
    if (current && !input.revise) throw new TableSessionServiceError("Orders changed after bill generation. Explicit bill revision is required.");
    if (current?.outstandingAmount && current.outstandingAmount > 0 && current.amountPaid > 0) {
      throw new TableSessionServiceError("A partially paid bill cannot be revised. Settle or reverse its payments first.");
    }
    const amountPaid = Math.max(consolidated.amountPaid, current?.status === "PAID" ? current.amountPaid : 0);
    const outstandingAmount = Math.max(0, Math.round((consolidated.total - amountPaid) * 100) / 100);
    return tableSessionRepository.issueBill({
      organizationId: session.organizationId,
      restaurantId: input.restaurantId,
      tableSessionId: session.id,
      serviceLocationId: session.serviceLocationId,
      status: outstandingAmount === 0 ? "PAID" : "ISSUED",
      ...consolidated,
      amountPaid,
      outstandingAmount,
      splitMode: "NONE",
      allocations: [],
      paymentLedger: current?.status === "PAID" ? current.paymentLedger : [],
      issuedAt: new Date().toISOString(),
      issuedBy: input.actor,
    }, current?.version ?? 0);
  }

  async splitBill(input: {
    restaurantId: string;
    billId: string;
    version: number;
    mode: Exclude<BillSplitMode, "NONE">;
    customers?: number;
    custom?: { label: string; amount: number }[];
    items?: { label: string; lines: { allocationKey: string; quantity: number }[] }[];
  }) {
    const bill = await tableSessionRepository.latestBill(input.restaurantId, (await this.requireBill(input.restaurantId, input.billId)).tableSessionId);
    if (!bill || bill.id !== input.billId || bill.version !== input.version) throw new TableSessionServiceError("Bill version changed. Refresh and try again.");
    if (bill.amountPaid > 0) throw new TableSessionServiceError("Split cannot change after payment has started.");
    const allocations = createBillAllocations({ mode: input.mode, total: bill.total, lines: bill.lines, customers: input.customers, custom: input.custom, items: input.items });
    const updated = await tableSessionRepository.setAllocations(input.restaurantId, bill.id, bill.version, input.mode, allocations);
    if (!updated) throw new TableSessionServiceError("Bill changed concurrently. Refresh and try again.");
    return updated;
  }

  private async requireBill(restaurantId: string, billId: string) {
    // Bill IDs are resolved through active overviews to preserve outlet scoping.
    const { MasterBillModel } = await import("@/lib/db/models");
    const row = await MasterBillModel.findOne({ restaurantId, id: billId }).lean();
    if (!row) throw new TableSessionServiceError("Bill not found.", 404);
    return row as unknown as { tableSessionId: string };
  }

  async recordPayment(input: { restaurantId: string; billId: string; amount: number; method: "CASH" | "UPI" | "CARD"; actor: PaymentAuditActor; idempotencyKey: string; allocationId?: string }) {
    if (input.method === "UPI") throw new TableSessionServiceError("UPI payments require verified provider confirmation.");
    try {
      const bill = await tableSessionRepository.recordPayment(input.restaurantId, input.billId, input.amount, input.method, input.actor, input.idempotencyKey, input.allocationId);
      if (!bill) throw new TableSessionServiceError("Bill not found.", 404);
      return bill;
    } catch (error) {
      if (error instanceof TableSessionServiceError) throw error;
      throw new TableSessionServiceError(error instanceof Error ? error.message : "Unable to record payment.");
    }
  }

  async close(restaurantId: string, tableSessionId: string, actor: PaymentAuditActor) {
    const session = await tableSessionRepository.findById(restaurantId, tableSessionId);
    if (!session || !["ACTIVE", "BILLING", "PAYMENT_PENDING"].includes(session.status)) throw new TableSessionServiceError("Active table session not found.", 404);
    await tableSessionRepository.attachLegacyOpenOrders(restaurantId, session.serviceLocationId, session.id);
    const orders = await tableSessionRepository.listOrders(restaurantId, tableSessionId);
    if (orders.some((order) => order.status === "PENDING" || order.items.some((item) => item.lineId && !(order.kotLineIds ?? []).includes(item.lineId) && ((order.kotLineIds ?? []).length > 0 || order.status === "ACCEPTED")))) {
      throw new TableSessionServiceError("Send every new item to the kitchen before finishing this table.");
    }
    const bill = await tableSessionRepository.latestBill(restaurantId, tableSessionId);
    if (!bill || !["ISSUED", "PARTIALLY_PAID", "PAID"].includes(bill.status)) throw new TableSessionServiceError("Create the final bill before ending this table visit.");
    if (bill.outstandingAmount > 0 || bill.status !== "PAID") {
      throw new TableSessionServiceError("Record the customer's full payment before completing this table visit.");
    }
    const closed = await tableSessionRepository.close(restaurantId, tableSessionId, actor);
    if (!closed) throw new TableSessionServiceError("This table visit could not be ended. Refresh and try again.");
    return closed;
  }

  async listFloor(restaurantId: string): Promise<FloorTableRow[]> {
    const [tables, sessions, openOrders] = await Promise.all([
      tableRepository.findByRestaurantId(restaurantId),
      tableSessionRepository.listActiveByRestaurant(restaurantId),
      orderRepository.findOpenForRestaurant(restaurantId),
    ]);
    const sessionByTable = new Map(sessions.map((session) => [session.serviceLocationId, session]));
    const ordersByTable = new Map<string, RestaurantOrder[]>();
    for (const order of openOrders) {
      if (!order.tableId) continue;
      const list = ordersByTable.get(order.tableId) ?? [];
      list.push(order);
      ordersByTable.set(order.tableId, list);
    }
    const bills = await Promise.all(
      sessions.map(async (session) => [session.id, await tableSessionRepository.latestBill(restaurantId, session.id)] as const),
    );
    const billBySession = new Map(bills);

    return tables
      .slice()
      .sort((a, b) => a.tableNumber - b.tableNumber)
      .map((table) => {
        const session = sessionByTable.get(table.id) ?? null;
        const bill = session ? billBySession.get(session.id) ?? null : null;
        const tableOrders = ordersByTable.get(table.id) ?? [];
        const openOrders = tableOrders
          .slice()
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .map(toFloorOpenOrder);
        const openOrderTotal = openOrders.reduce((sum, order) => sum + order.total, 0);
        const outstandingAmount = bill ? Number(bill.outstandingAmount ?? 0) : 0;
        const paidReady = Boolean(bill && bill.status === "PAID" && outstandingAmount <= 0);
        const unpaidBill = Boolean(bill && outstandingAmount > 0);
        let status: FloorTableStatus = "FREE";
        let statusLabel = "Free";
        if (!table.isActive) {
          status = "INACTIVE";
          statusLabel = "Inactive";
        } else if (unpaidBill) {
          status = "UNPAID_BILL";
          statusLabel = "Unpaid bill";
        } else if (paidReady) {
          status = "PAID_READY";
          statusLabel = "Paid · ready to free";
        } else if (session) {
          status = "ACTIVE_PARTY";
          statusLabel = tableOrders.length ? "Active party" : "Active party · no orders";
        } else if (table.status === "CLEANING") {
          status = "CLEANING";
          statusLabel = "Cleaning";
        } else if (table.status === "OCCUPIED" || table.status === "BILL_REQUESTED" || table.status === "PAYMENT_PENDING" || tableOrders.length) {
          status = "OCCUPIED";
          statusLabel = tableOrders.length ? "Occupied" : "Marked occupied";
        }
        const canFree = table.isActive && (Boolean(session) || status === "OCCUPIED" || status === "CLEANING" || tableOrders.length > 0);
        const requiresUnpaidConfirm = Boolean(session && !paidReady);
        return {
          table,
          status,
          statusLabel,
          session,
          bill,
          openOrderCount: openOrders.length,
          openOrderTotal,
          openOrders,
          outstandingAmount,
          canFree,
          requiresUnpaidConfirm,
        };
      });
  }

  /**
   * Admin free-table: paid visits use the same close path as captain;
   * unpaid / abandoned parties require confirmUnpaid and force-release (void + cancel).
   */
  async freeTable(
    restaurantId: string,
    tableId: string,
    actor: PaymentAuditActor,
    options: { confirmUnpaid?: boolean; organizationId?: string } = {},
  ) {
    const table = await tableRepository.findByRestaurantAndId(restaurantId, tableId);
    if (!table) throw new TableSessionServiceError("Table not found.", 404);
    if (!table.isActive) throw new TableSessionServiceError("This table is inactive.", 409);

    let session = await tableSessionRepository.findActive(restaurantId, tableId);
    const openOrders = await orderRepository.findOpenForTable(restaurantId, tableId);
    if (!session && openOrders.length) {
      // Attach legacy open orders into a session so release stays atomic.
      const ensured = await tableSessionRepository.ensureActive({
        organizationId: options.organizationId,
        restaurantId,
        serviceLocationId: table.id,
        tableNumberSnapshot: table.tableNumber,
        locationType: table.locationType ?? "TABLE",
        openedBy: actor,
        guestCount: undefined,
        customerReference: undefined,
        closedAt: undefined,
        closedBy: undefined,
      });
      await tableSessionRepository.attachLegacyOpenOrders(restaurantId, table.id, ensured.id);
      session = ensured;
    }

    if (session) {
      const bill = await tableSessionRepository.latestBill(restaurantId, session.id);
      const paidReady = Boolean(bill && bill.status === "PAID" && Number(bill.outstandingAmount) <= 0);
      if (paidReady) {
        // Same close path captains use after a fully paid bill.
        const closed = await this.close(restaurantId, session.id, actor);
        return { mode: "CLOSED" as const, session: closed, table: await tableRepository.findByRestaurantAndId(restaurantId, tableId) };
      }
      if (!options.confirmUnpaid) {
        const outstanding = bill ? Number(bill.outstandingAmount) : 0;
        throw new TableSessionServiceError(
          outstanding > 0
            ? `This table still has ₹${outstanding.toFixed(2)} unpaid. Confirm to void the bill, cancel open orders, and free the table.`
            : "This table has an active party that is not fully paid. Confirm to cancel the visit and free the table.",
          409,
        );
      }
      const released = await tableSessionRepository.forceRelease(
        restaurantId,
        session.id,
        actor,
        "Admin freed table — active party cleared (bill voided / open orders cancelled).",
      );
      if (!released) throw new TableSessionServiceError("Unable to free this table. Refresh and try again.");
      return { mode: "FORCE_RELEASED" as const, session: released, table: await tableRepository.findByRestaurantAndId(restaurantId, tableId) };
    }

    if (table.status !== "OPEN") {
      const updated = await tableRepository.setFloorStatus(restaurantId, tableId, "OPEN");
      if (!updated) throw new TableSessionServiceError("Unable to free this table. Refresh and try again.");
      return { mode: "STATUS_RESET" as const, session: null, table: updated };
    }

    throw new TableSessionServiceError("This table is already free.", 409);
  }

  async move(restaurantId: string, tableSessionId: string, destination: { id: string; tableNumber: number; locationType: "TABLE" | "ROOM" }) {
    const existing = await tableSessionRepository.findById(restaurantId, tableSessionId);
    if (!existing || existing.status === "CLOSED") throw new TableSessionServiceError("Active table session not found.", 404);
    if (await tableSessionRepository.latestBill(restaurantId, tableSessionId)) throw new TableSessionServiceError("A session with bill history cannot be moved.");
    if (await tableSessionRepository.findActive(restaurantId, destination.id)) throw new TableSessionServiceError("Destination already has an active session. Use merge instead.");
    const moved = await tableSessionRepository.moveSession(restaurantId, tableSessionId, destination);
    if (!moved) throw new TableSessionServiceError("Active table session not found.", 404);
    return moved;
  }

  async merge(restaurantId: string, sourceSessionId: string, destinationSessionId: string) {
    if (sourceSessionId === destinationSessionId) throw new TableSessionServiceError("Choose a different destination table.");
    const [source, destination, sourceBill, destinationBill] = await Promise.all([
      tableSessionRepository.findById(restaurantId, sourceSessionId),
      tableSessionRepository.findById(restaurantId, destinationSessionId),
      tableSessionRepository.latestBill(restaurantId, sourceSessionId),
      tableSessionRepository.latestBill(restaurantId, destinationSessionId),
    ]);
    if (!source || !destination || source.status !== "ACTIVE" || destination.status !== "ACTIVE") throw new TableSessionServiceError("Both tables need active sessions before merging.");
    if (sourceBill || destinationBill) throw new TableSessionServiceError("Sessions with bill history cannot be merged.");
    const merged = await tableSessionRepository.mergeSessions(restaurantId, sourceSessionId, destinationSessionId);
    if (!merged) throw new TableSessionServiceError("Destination table session not found.", 404);
    return merged;
  }
}

export const tableSessionService = new TableSessionService();
