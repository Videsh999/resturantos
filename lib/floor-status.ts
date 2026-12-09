import type { MasterBill, RestaurantTable, TableSession } from "@/types";

export type FloorTableStatus =
  | "FREE"
  | "ACTIVE_PARTY"
  | "UNPAID_BILL"
  | "PAID_READY"
  | "OCCUPIED"
  | "CLEANING"
  | "INACTIVE";

export type FloorTableRow = {
  table: RestaurantTable;
  status: FloorTableStatus;
  statusLabel: string;
  session: TableSession | null;
  bill: MasterBill | null;
  openOrderCount: number;
  openOrderTotal: number;
  outstandingAmount: number;
  canFree: boolean;
  requiresUnpaidConfirm: boolean;
};
