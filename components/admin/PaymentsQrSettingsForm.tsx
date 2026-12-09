"use client";

import { useMemo, useState, useTransition } from "react";
import { Building2, Check, CreditCard, ImagePlus, QrCode, Trash2, Wallet } from "lucide-react";
import type { RestaurantBillingSettings } from "@/types";
import { api } from "@/lib/api";

type PaymentsDraft = Pick<
  RestaurantBillingSettings,
  | "upiEnabled"
  | "upiId"
  | "upiPayeeName"
  | "upiStaticQrUrl"
  | "upiBankName"
  | "upiAccountName"
  | "upiDetailsNote"
>;

function pickPayments(billing: RestaurantBillingSettings): PaymentsDraft {
  return {
    upiEnabled: billing.upiEnabled ?? false,
    upiId: billing.upiId ?? "",
    upiPayeeName: billing.upiPayeeName ?? "",
    upiStaticQrUrl: billing.upiStaticQrUrl ?? "",
    upiBankName: billing.upiBankName ?? "",
    upiAccountName: billing.upiAccountName ?? "",
    upiDetailsNote: billing.upiDetailsNote ?? "",
  };
}

export default function PaymentsQrSettingsForm({
  restaurantId,
  restaurantName,
  initialBilling,
}: {
  restaurantId: string;
  restaurantName: string;
  initialBilling: RestaurantBillingSettings;
}) {
  const [fullBilling, setFullBilling] = useState(initialBilling);
  const [draft, setDraft] = useState<PaymentsDraft>(() => pickPayments(initialBilling));
  const [saved, setSaved] = useState<PaymentsDraft>(() => pickPayments(initialBilling));
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [qrUploadBusy, setQrUploadBusy] = useState(false);

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(saved), [draft, saved]);
  const canShow = Boolean(draft.upiEnabled && ((draft.upiId ?? "").trim() || (draft.upiStaticQrUrl ?? "").trim()));

  function patch<K extends keyof PaymentsDraft>(key: K, value: PaymentsDraft[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  function save() {
    startTransition(async () => {
      setMessage(null);
      try {
        const response = await fetch("/api/admin/billing", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...fullBilling, ...draft }),
        });
        const json = await response.json();
        if (!json.success) throw new Error(json.error || "Save failed");
        const next = json.data as RestaurantBillingSettings;
        setFullBilling(next);
        const payments = pickPayments(next);
        setSaved(payments);
        setDraft(payments);
        setMessage("Payment QR saved. Guests and captains see it on the bill pay step.");
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Save failed");
      }
    });
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-neutral-400">Payments</p>
        <h1 className="text-3xl font-black tracking-tight">Payment QR</h1>
        <p className="max-w-2xl text-sm text-neutral-500">
          Upload your UPI QR and optional bank details once. They appear for every unpaid bill — guest menu, captain, and POS.
        </p>
      </header>

      <section className="rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-6">
        <label className="flex items-center justify-between gap-4">
          <span className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-neutral-900 text-white">
              <QrCode className="h-5 w-5" />
            </span>
            <span>
              <strong className="block text-neutral-900">Show payment QR</strong>
              <span className="text-sm text-neutral-500">Turn on when UPI ID or uploaded QR is ready.</span>
            </span>
          </span>
          <input
            type="checkbox"
            checked={draft.upiEnabled ?? false}
            onChange={(event) => patch("upiEnabled", event.target.checked)}
            className="h-5 w-5"
          />
        </label>
      </section>

      <section className="space-y-4 rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-2">
          <Wallet className="h-4 w-4 text-neutral-500" />
          <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-neutral-500">UPI</h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm">
            UPI ID
            <input
              value={draft.upiId ?? ""}
              onChange={(event) => patch("upiId", event.target.value)}
              placeholder="merchant@bank"
              autoCapitalize="none"
              spellCheck={false}
              className="mt-1 min-h-11 w-full rounded-xl border border-neutral-200 px-3 font-mono"
            />
          </label>
          <label className="text-sm">
            Payee name
            <input
              value={draft.upiPayeeName ?? ""}
              onChange={(event) => patch("upiPayeeName", event.target.value)}
              placeholder={restaurantName}
              className="mt-1 min-h-11 w-full rounded-xl border border-neutral-200 px-3"
            />
          </label>
        </div>
      </section>

      <section className="space-y-4 rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-2">
          <ImagePlus className="h-4 w-4 text-neutral-500" />
          <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-neutral-500">QR image</h2>
        </div>
        <p className="text-sm text-neutral-500">
          Upload your bank or UPI QR. Used as a fallback when a dynamic amount QR cannot be generated.
        </p>
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={qrUploadBusy}
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            setQrUploadBusy(true);
            setMessage(null);
            try {
              const media = await api.uploadMedia(file, restaurantId);
              patch("upiStaticQrUrl", media.url);
              setMessage("QR uploaded. Save to publish it.");
            } catch (error) {
              setMessage(error instanceof Error ? error.message : "QR upload failed");
            } finally {
              setQrUploadBusy(false);
              event.target.value = "";
            }
          }}
          className="block w-full text-sm"
        />
        {draft.upiStaticQrUrl ? (
          <div className="flex flex-wrap items-end gap-4">
            <img
              src={draft.upiStaticQrUrl}
              alt="Uploaded payment QR"
              className="h-44 w-44 rounded-2xl border border-neutral-200 object-contain"
            />
            <button
              type="button"
              onClick={() => patch("upiStaticQrUrl", "")}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-neutral-300 px-3 text-sm font-semibold text-neutral-700"
            >
              <Trash2 className="h-4 w-4" /> Remove QR
            </button>
          </div>
        ) : null}
      </section>

      <section className="space-y-4 rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-neutral-500" />
          <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-neutral-500">Bank details</h2>
        </div>
        <p className="text-sm text-neutral-500">Optional. Shown under the QR so guests can confirm the right account.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm">
            Bank name
            <input
              value={draft.upiBankName ?? ""}
              onChange={(event) => patch("upiBankName", event.target.value)}
              placeholder="HDFC Bank"
              className="mt-1 min-h-11 w-full rounded-xl border border-neutral-200 px-3"
            />
          </label>
          <label className="text-sm">
            Account name
            <input
              value={draft.upiAccountName ?? ""}
              onChange={(event) => patch("upiAccountName", event.target.value)}
              placeholder={restaurantName}
              className="mt-1 min-h-11 w-full rounded-xl border border-neutral-200 px-3"
            />
          </label>
          <label className="text-sm sm:col-span-2">
            Short note
            <input
              value={draft.upiDetailsNote ?? ""}
              onChange={(event) => patch("upiDetailsNote", event.target.value)}
              placeholder="e.g. Current account · confirm before paying"
              maxLength={280}
              className="mt-1 min-h-11 w-full rounded-xl border border-neutral-200 px-3"
            />
          </label>
        </div>
      </section>

      <section className="rounded-3xl border border-dashed border-neutral-300 bg-neutral-50 p-5">
        <div className="flex items-center gap-2 text-sm font-bold text-neutral-800">
          <CreditCard className="h-4 w-4" />
          Live preview
        </div>
        {canShow ? (
          <div className="mt-4 max-w-sm rounded-2xl border border-neutral-200 bg-white p-4 text-center">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-neutral-500">Scan and pay via UPI</p>
            {draft.upiStaticQrUrl ? (
              <img src={draft.upiStaticQrUrl} alt="" className="mx-auto mt-3 h-36 w-36 object-contain" />
            ) : (
              <div className="mx-auto mt-3 grid h-36 w-36 place-items-center rounded-xl bg-neutral-100 text-xs text-neutral-500">
                Dynamic QR at pay
              </div>
            )}
            <p className="mt-2 break-all font-mono text-xs text-neutral-600">{draft.upiId || "UPI ID optional with QR"}</p>
            {(draft.upiBankName || draft.upiAccountName || draft.upiDetailsNote) && (
              <div className="mt-3 space-y-0.5 text-xs text-neutral-600">
                {draft.upiAccountName ? <p className="font-semibold text-neutral-800">{draft.upiAccountName}</p> : null}
                {draft.upiBankName ? <p>{draft.upiBankName}</p> : null}
                {draft.upiDetailsNote ? <p>{draft.upiDetailsNote}</p> : null}
              </div>
            )}
          </div>
        ) : (
          <p className="mt-3 text-sm text-neutral-500">Enable + add a UPI ID or QR image to preview.</p>
        )}
      </section>

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-neutral-200 bg-white/95 p-3 shadow-lg backdrop-blur">
        <button
          type="button"
          disabled={!dirty || pending}
          onClick={save}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-neutral-900 px-4 text-sm font-bold text-white disabled:opacity-40"
        >
          <Check className="h-4 w-4" />
          {pending ? "Saving…" : "Save payment QR"}
        </button>
        {message ? <p className="text-sm text-neutral-600">{message}</p> : null}
        {dirty && !message ? <p className="text-sm text-amber-700">Unsaved changes</p> : null}
      </div>
    </div>
  );
}
