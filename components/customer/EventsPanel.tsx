"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, Ticket, X } from "lucide-react";
import SmartImage from "@/components/shared/SmartImage";

type PublicTier = {
  id: string;
  name: string;
  price: number;
  capacity: number;
  soldCount: number;
  remaining: number;
  description?: string;
  maxPerBooking?: number;
  guestCount?: number;
  includes?: string;
};

type PublicEvent = {
  id: string;
  title: string;
  shortDescription?: string;
  subtitle?: string;
  description?: string;
  category?: string;
  posterUrl?: string;
  videoUrl?: string;
  startsAt: string;
  endsAt?: string;
  venueLabel?: string;
  highlights?: string[];
  termsAndConditions?: string;
  contactPhone?: string;
  contactEmail?: string;
  entryType: "FREE" | "PAID" | "MIXED";
  fromPrice: number | null;
  remainingTickets: number;
  remainingPackages: number;
  ticketTiers: PublicTier[];
  tablePackages: PublicTier[];
};

type BookingResult = {
  id: string;
  bookingReference: string;
  status: string;
  paymentStatus: string;
  totalAmount: number;
  tierOrPackageName: string;
  quantity: number;
};

type Step = "list" | "detail" | "book" | "done";

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  const result = await response.json() as { success: boolean; data?: T; error?: string };
  if (!response.ok || !result.success) throw new Error(result.error ?? "Unable to load events.");
  return result.data as T;
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const result = await response.json() as { success: boolean; data?: T; error?: string };
  if (!response.ok || !result.success) throw new Error(result.error ?? "Unable to complete booking.");
  return result.data as T;
}

function formatEventWhen(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function EventsPanel({
  restaurantSlug,
  onClose,
}: {
  restaurantSlug: string;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  const [events, setEvents] = useState<PublicEvent[]>([]);
  const [selected, setSelected] = useState<PublicEvent | null>(null);
  const [step, setStep] = useState<Step>("list");
  const [kind, setKind] = useState<"TICKET" | "TABLE_PACKAGE">("TICKET");
  const [optionId, setOptionId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [booking, setBooking] = useState<BookingResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKeyDown);
      previous?.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await getJson<PublicEvent[]>(`/api/public/events?slug=${encodeURIComponent(restaurantSlug)}`);
        if (cancelled) return;
        setEvents(data);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Unable to load events.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [restaurantSlug]);

  const options = useMemo(() => {
    if (!selected) return [];
    return kind === "TICKET" ? selected.ticketTiers : selected.tablePackages;
  }, [selected, kind]);

  const selectedOption = options.find((option) => option.id === optionId);

  const openDetail = (event: PublicEvent) => {
    setSelected(event);
    setBooking(null);
    setStep("detail");
    const firstTier = event.ticketTiers.find((tier) => tier.remaining > 0);
    const firstPackage = event.tablePackages.find((pkg) => pkg.remaining > 0);
    if (firstTier) {
      setKind("TICKET");
      setOptionId(firstTier.id);
    } else if (firstPackage) {
      setKind("TABLE_PACKAGE");
      setOptionId(firstPackage.id);
    } else {
      setOptionId("");
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selected || !optionId) return;
    setBusy(true);
    setError("");
    try {
      const result = await postJson<BookingResult>("/api/public/events/bookings", {
        slug: restaurantSlug,
        eventId: selected.id,
        kind,
        tierOrPackageId: optionId,
        quantity: Number(quantity || 1),
        customerName: name,
        customerPhone: phone,
        customerEmail: email || undefined,
      });
      setBooking(result);
      setStep("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to book.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-6">
      <button type="button" aria-label="Close events" className="absolute inset-0 cursor-default" onClick={onClose} />
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Events"
        tabIndex={-1}
        className="relative z-10 flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-[#0c0c0f] text-white shadow-2xl sm:rounded-3xl"
      >
        <header className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2">
            {step !== "list" && step !== "done" && (
              <button
                type="button"
                onClick={() => setStep(step === "book" ? "detail" : "list")}
                className="grid h-9 w-9 place-items-center rounded-full bg-white/10"
                aria-label="Back"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/50">Tonight at the venue</p>
              <h2 className="text-lg font-bold">{step === "list" ? "Events" : selected?.title ?? "Events"}</h2>
            </div>
          </div>
          <button ref={closeButtonRef} type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full bg-white/10" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="overflow-y-auto px-4 py-4">
          {loading && <p className="text-sm text-white/60">Loading upcoming events…</p>}
          {error && <p role="alert" className="mb-3 text-sm text-rose-300">{error}</p>}

          {step === "list" && !loading && events.length === 0 && (
            <p className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-sm text-white/55">
              No upcoming events published yet.
            </p>
          )}

          {step === "list" && (
            <div className="space-y-3">
              {events.map((event) => (
                <button
                  key={event.id}
                  type="button"
                  onClick={() => openDetail(event)}
                  className="w-full overflow-hidden rounded-3xl border border-white/10 text-left transition hover:border-white/30"
                >
                  <div className="relative aspect-[16/10] bg-neutral-900">
                    {event.posterUrl ? (
                      <SmartImage src={event.posterUrl} alt="" sizes="(max-width: 640px) 100vw, 512px" className="object-cover" />
                    ) : (
                      <div className="absolute inset-0 bg-gradient-to-br from-fuchsia-700/50 via-neutral-900 to-amber-700/30" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black via-black/25 to-transparent" />
                    <span className="absolute left-3 top-3 rounded-full bg-emerald-400 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-black">
                      Upcoming
                    </span>
                    <div className="absolute inset-x-0 bottom-0 p-4">
                      <h3 className="text-xl font-black uppercase tracking-wide">{event.title}</h3>
                      {(event.shortDescription || event.subtitle) && (
                        <p className="mt-1 line-clamp-2 text-sm text-white/75">{event.shortDescription || event.subtitle}</p>
                      )}
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-white/65">{formatEventWhen(event.startsAt)}</p>
                        <p className="text-sm font-semibold">
                          {event.fromPrice === 0 || event.entryType === "FREE"
                            ? "Free entry"
                            : event.fromPrice != null
                              ? `Entry from ₹${event.fromPrice}`
                              : "Book now"}
                        </p>
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {step === "detail" && selected && (
            <div className="space-y-4">
              <div className="relative aspect-[16/10] overflow-hidden rounded-3xl bg-neutral-900">
                {selected.posterUrl ? (
                  <SmartImage src={selected.posterUrl} alt="" sizes="(max-width: 640px) 100vw, 512px" className="object-cover" />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-fuchsia-700/50 via-neutral-900 to-amber-700/30" />
                )}
              </div>
              <div>
                <p className="text-sm text-white/65">{formatEventWhen(selected.startsAt)}</p>
                {selected.venueLabel && <p className="mt-1 text-sm text-white/65">{selected.venueLabel}</p>}
                {selected.description && <p className="mt-3 text-sm leading-relaxed text-white/80">{selected.description}</p>}
                {selected.highlights && selected.highlights.length > 0 && (
                  <ul className="mt-3 space-y-1 text-sm text-white/75">
                    {selected.highlights.map((item) => <li key={item}>• {item}</li>)}
                  </ul>
                )}
                {selected.ticketTiers.length > 0 && (
                  <div className="mt-4 space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45">Tickets</p>
                    {selected.ticketTiers.map((tier) => (
                      <div key={tier.id} className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-3 py-2.5">
                        <div>
                          <p className="text-sm font-semibold">{tier.name}</p>
                          <p className="text-xs text-white/50">{tier.remaining} left</p>
                        </div>
                        <p className="text-sm font-bold">{tier.price === 0 ? "Free" : `₹${tier.price}`}</p>
                      </div>
                    ))}
                  </div>
                )}
                {selected.tablePackages.length > 0 && (
                  <div className="mt-4 space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45">Tables / VIP</p>
                    {selected.tablePackages.map((pkg) => (
                      <div key={pkg.id} className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-3 py-2.5">
                        <div>
                          <p className="text-sm font-semibold">{pkg.name}</p>
                          <p className="text-xs text-white/50">{pkg.remaining} left{pkg.guestCount ? ` · ${pkg.guestCount} guests` : ""}</p>
                        </div>
                        <p className="text-sm font-bold">{pkg.price === 0 ? "Free" : `₹${pkg.price}`}</p>
                      </div>
                    ))}
                  </div>
                )}
                {selected.termsAndConditions && (
                  <p className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-3 text-xs text-white/55">
                    {selected.termsAndConditions}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setStep("book")}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-white text-sm font-bold text-black"
              >
                <Ticket className="h-4 w-4" /> Book now
              </button>
            </div>
          )}

          {step === "book" && selected && (
            <form onSubmit={submit} className="space-y-3 rounded-3xl border border-white/10 bg-white/5 p-4">
              <div className="flex gap-2">
                {selected.ticketTiers.length > 0 && (
                  <button type="button" onClick={() => { setKind("TICKET"); setOptionId(selected.ticketTiers[0]?.id ?? ""); }} className={`h-9 rounded-full px-3 text-xs font-semibold ${kind === "TICKET" ? "bg-white text-black" : "bg-white/10 text-white"}`}>
                    Tickets
                  </button>
                )}
                {selected.tablePackages.length > 0 && (
                  <button type="button" onClick={() => { setKind("TABLE_PACKAGE"); setOptionId(selected.tablePackages[0]?.id ?? ""); }} className={`h-9 rounded-full px-3 text-xs font-semibold ${kind === "TABLE_PACKAGE" ? "bg-white text-black" : "bg-white/10 text-white"}`}>
                    Tables / VIP
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {options.map((option) => {
                  const disabled = option.remaining <= 0;
                  return (
                    <label key={option.id} className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border px-3 py-3 ${optionId === option.id ? "border-white bg-white/10" : "border-white/10"} ${disabled ? "opacity-40" : ""}`}>
                      <span className="flex items-center gap-3">
                        <input type="radio" name="option" disabled={disabled} checked={optionId === option.id} onChange={() => setOptionId(option.id)} />
                        <span>
                          <span className="block text-sm font-semibold">{option.name}</span>
                          <span className="block text-xs text-white/55">{option.remaining} left{option.guestCount ? ` · ${option.guestCount} guests` : ""}</span>
                        </span>
                      </span>
                      <span className="text-sm font-bold">{option.price === 0 ? "Free" : `₹${option.price}`}</span>
                    </label>
                  );
                })}
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <label className="text-xs text-white/55">Name<input required value={name} onChange={(e) => setName(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-white/15 bg-black/40 px-3 text-sm text-white" /></label>
                <label className="text-xs text-white/55">Phone<input required value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-white/15 bg-black/40 px-3 text-sm text-white" /></label>
                <label className="text-xs text-white/55 sm:col-span-2">Email (optional)<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-white/15 bg-black/40 px-3 text-sm text-white" /></label>
                {kind === "TICKET" && (
                  <label className="text-xs text-white/55">Quantity
                    <input type="number" min={1} max={selectedOption?.maxPerBooking ?? 10} value={quantity} onChange={(e) => setQuantity(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-white/15 bg-black/40 px-3 text-sm text-white" />
                  </label>
                )}
              </div>

              {selectedOption && selectedOption.price > 0 && (
                <p className="rounded-2xl border border-amber-300/20 bg-amber-300/10 px-3 py-2 text-xs text-amber-100">
                  Online card checkout is not connected yet. Your booking will be saved as unpaid — pay at the venue or wait for staff confirmation.
                </p>
              )}

              <button type="submit" disabled={busy || !optionId} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-white text-sm font-bold text-black disabled:opacity-50">
                <Ticket className="h-4 w-4" />
                {busy ? "Booking…" : selectedOption?.price === 0 ? "Confirm free entry" : "Request booking"}
              </button>
            </form>
          )}

          {step === "done" && booking && (
            <div className="rounded-3xl border border-emerald-400/30 bg-emerald-400/10 p-5 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-300" />
              <h3 className="mt-3 text-lg font-bold">Booking confirmed</h3>
              <p className="mt-2 font-mono text-2xl font-bold tracking-wide text-white">{booking.bookingReference}</p>
              <p className="mt-2 text-sm text-white/70">
                {booking.tierOrPackageName} × {booking.quantity} · ₹{booking.totalAmount.toFixed(0)}
              </p>
              <p className="mt-1 text-xs uppercase tracking-wide text-white/45">
                {booking.status.replace("_", " ")} · {booking.paymentStatus.replace("_", " ")}
              </p>
              <p className="mt-4 text-xs text-white/50">
                Save this reference. Show it at the door — no app install required.
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
