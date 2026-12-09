import type { MasterBill, OrderStatus, PaymentStatus, RestaurantTable, TableSession } from "@/types";

export type FloorTableStatus =
  | "FREE"
  | "ACTIVE_PARTY"
  | "UNPAID_BILL"
  | "PAID_READY"
  | "OCCUPIED"
  | "CLEANING"
  | "INACTIVE";

/** Compact open-order snapshot for admin Floor status (line items included). */
export type FloorOpenOrder = {
  id: string;
  orderNumber: number;
  status: OrderStatus;
  total: number;
  createdAt: string;
  paymentStatus: PaymentStatus;
  items: Array<{
    dishNameSnapshot: string;
    quantity: number;
    itemTotal: number;
    note?: string;
    addons: Array<{ nameSnapshot: string; quantity: number }>;
  }>;
};

export type FloorTableRow = {
  table: RestaurantTable;
  status: FloorTableStatus;
  statusLabel: string;
  session: TableSession | null;
  bill: MasterBill | null;
  openOrderCount: number;
  openOrderTotal: number;
  openOrders: FloorOpenOrder[];
  outstandingAmount: number;
  canFree: boolean;
  requiresUnpaidConfirm: boolean;
};
