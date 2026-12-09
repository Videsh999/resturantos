"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import type { FloorTableRow, FloorTableStatus } from "@/lib/floor-status";
import { locationName, locationType } from "@/lib/service-location";
import AdminModal from "@/components/admin/AdminModal";

type FloorStatusManagerProps = {
  restaurantSlug: string;
  currency?: string;
  initialRows: FloorTableRow[];
};

function money(value: number, currency: string) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(value);
}

const STATUS_STYLES: Record<FloorTableStatus, string> = {
  FREE: "bg-emerald-50 text-emerald-800 ring-emerald-100",
  ACTIVE_PARTY: "bg-amber-50 text-amber-900 ring-amber-100",
  UNPAID_BILL: "bg-rose-50 text-rose-800 ring-rose-100",
  PAID_READY: "bg-sky-50 text-sky-900 ring-sky-100",
  OCCUPIED: "bg-orange-50 text-orange-900 ring-orange-100",
  CLEANING: "bg-neutral-100 text-neutral-700 ring-neutral-200",
  INACTIVE: "bg-neutral-50 text-neutral-500 ring-neutral-200",
};

export default function FloorStatusManager({
  restaurantSlug,
  currency = "INR",
  initialRows,
}: FloorStatusManagerProps) {
  const [rows, setRows] = useState(initialRows);
  const [kind, setKind] = useState<"TABLE" | "ROOM">("TABLE");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [confirmRow, setConfirmRow] = useState<FloorTableRow | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await fetch("/api/admin/floor", { cache: "no-store" });
      const json = (await response.json()) as { success: boolean; data?: FloorTableRow[]; error?: string };
      if (!json.success || !json.data) throw new Error(json.error || "Unable to load floor status.");
      setRows(json.data);
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Unable to refresh floor." });
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => void refresh(), 20_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const visible = useMemo(
    () => rows.filter((row) => locationType(row.table) === kind),
    [kind, rows],
  );

  const counts = useMemo(() => {
    const tally = { free: 0, busy: 0, unpaid: 0 };
    for (const row of visible) {
      if (row.status === "FREE") tally.free += 1;
      else if (row.status === "UNPAID_BILL") tally.unpaid += 1;
      else if (row.status !== "INACTIVE") tally.busy += 1;
    }
    return tally;
  }, [visible]);

  const freeTable = async (row: FloorTableRow, confirmUnpaid: boolean) => {
    setBusyId(row.table.id);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/floor/${encodeURIComponent(row.table.id)}/free`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmUnpaid }),
      });
      const json = (await response.json()) as { success: boolean; error?: string; data?: { mode: string } };
      if (!json.success) {
        if (!confirmUnpaid && row.requiresUnpaidConfirm && response.status === 409) {
          setConfirmRow(row);
          return;
        }
        throw new Error(json.error || "Unable to free table.");
      }
      setConfirmRow(null);
      const label = locationName(row.table);
      setMessage({
        tone: "ok",
        text:
          json.data?.mode === "FORCE_RELEASED"
            ? `${label} cleared. Guests can place a new order.`
            : `${label} is free.`,
      });
      await refresh();
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Unable to free table." });
    } finally {
      setBusyId(null);
    }
  };

  const onFreeClick = (row: FloorTableRow) => {
    if (row.requiresUnpaidConfirm) {
      setConfirmRow(row);
      return;
    }
    void freeTable(row, false);
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900 sm:text-3xl">Floor status</h1>
          <p className="mt-1 max-w-2xl text-sm text-neutral-500">
            See every table at a glance. Free a table to clear an active party so guests can order again — same outcome as a captain finishing the visit.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={refreshing}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 text-sm font-semibold text-neutral-900 transition hover:bg-neutral-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </header>

      <div role="tablist" aria-label="Location type" className="grid grid-cols-2 rounded-2xl bg-neutral-200/70 p-1 sm:max-w-md">
        {(["TABLE", "ROOM"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={kind === value}
            onClick={() => setKind(value)}
            className={`min-h-11 rounded-xl text-sm font-bold transition ${kind === value ? "bg-white text-neutral-900 shadow-sm" : "text-neutral-500"}`}
          >
            {value === "TABLE" ? `Tables (${rows.filter((row) => locationType(row.table) === "TABLE").length})` : `Rooms (${rows.filter((row) => locationType(row.table) === "ROOM").length})`}
          </button>
        ))}
      </div>

      <dl className="grid grid-cols-3 gap-3">
        {[
          { label: "Free", value: counts.free },
          { label: "In use", value: counts.busy },
          { label: "Unpaid", value: counts.unpaid },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl border border-neutral-200 bg-white p-4">
            <dt className="text-xs text-neutral-500">{item.label}</dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums text-neutral-900">{item.value}</dd>
          </div>
        ))}
      </dl>

      {message ? (
        <p
          role="status"
          className={`rounded-xl px-4 py-3 text-sm ${message.tone === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-700"}`}
        >
          {message.text}
        </p>
      ) : null}

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-300 p-10 text-center">
          <p className="text-sm font-semibold text-neutral-900">No {kind === "ROOM" ? "rooms" : "tables"} yet</p>
          <p className="mt-1 text-sm text-neutral-500">
            Add locations under{" "}
            <a href={`/admin/${encodeURIComponent(restaurantSlug)}/tables`} className="font-semibold underline underline-offset-2">
              Tables &amp; QR
            </a>
            .
          </p>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((row) => (
            <li
              key={row.table.id}
              className={`flex flex-col rounded-2xl border bg-white p-4 ${row.table.isActive ? "border-neutral-200" : "border-dashed border-neutral-300 opacity-75"}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-neutral-500">{row.table.label || locationName(row.table, false)}</p>
                  <h2 className="text-3xl font-bold tabular-nums text-neutral-900">{row.table.tableNumber}</h2>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${STATUS_STYLES[row.status]}`}>
                  {row.statusLabel}
                </span>
              </div>

              <div className="mt-3 space-y-1 text-xs text-neutral-500">
                {row.openOrderCount > 0 ? (
                  <p>
                    {row.openOrderCount} open {row.openOrderCount === 1 ? "order" : "orders"} · {money(row.openOrderTotal, currency)}
                  </p>
                ) : (
                  <p>{row.session ? "Party open · no live orders" : "Ready for guests"}</p>
                )}
                {row.outstandingAmount > 0 ? (
                  <p className="font-semibold text-rose-700">Outstanding {money(row.outstandingAmount, currency)}</p>
                ) : null}
                {row.status === "PAID_READY" ? <p className="font-semibold text-sky-800">Bill paid — safe to free</p> : null}
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {row.canFree ? (
                  <button
                    type="button"
                    disabled={busyId === row.table.id}
                    onClick={() => onFreeClick(row)}
                    className="inline-flex h-10 flex-1 items-center justify-center rounded-xl bg-neutral-900 px-4 text-sm font-bold text-white transition hover:bg-neutral-800 disabled:opacity-50"
                  >
                    {busyId === row.table.id ? "Freeing…" : "Free table"}
                  </button>
                ) : (
                  <span className="inline-flex h-10 flex-1 items-center justify-center rounded-xl border border-neutral-200 text-sm font-semibold text-neutral-400">
                    Already free
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <AdminModal
        title={confirmRow ? `Free ${locationName(confirmRow.table)}?` : "Free table"}
        open={Boolean(confirmRow)}
        onClose={() => setConfirmRow(null)}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmRow(null)}
              className="rounded-xl border border-neutral-200 px-4 py-2 text-sm font-semibold text-neutral-700 hover:bg-neutral-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!confirmRow || busyId === confirmRow?.table.id}
              onClick={() => confirmRow && void freeTable(confirmRow, true)}
              className="rounded-xl bg-rose-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
            >
              {busyId === confirmRow?.table.id ? "Freeing…" : "Yes, free table"}
            </button>
          </div>
        }
      >
        {confirmRow ? (
          <div className="space-y-3 text-sm text-neutral-700">
            {confirmRow.outstandingAmount > 0 ? (
              <>
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 font-semibold text-rose-800">
                  {money(confirmRow.outstandingAmount, currency)} is still unpaid on this table.
                </p>
                <p>
                  Freeing will <strong>void the bill</strong>, <strong>cancel open orders</strong>, and clear the active party so guests can start a new order.
                  Prefer recording payment in Captain or POS when the guest has paid.
                </p>
              </>
            ) : (
              <p>
                This table has an active party that is not ready for a normal paid close. Freeing will clear the session
                {confirmRow.openOrderCount ? " and cancel open orders" : ""} so the next guests can order.
              </p>
            )}
          </div>
        ) : null}
      </AdminModal>
    </div>
  );
}
