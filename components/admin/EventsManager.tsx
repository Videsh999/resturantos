"use client";

import { FormEvent, useMemo, useState } from "react";
import type { EventBooking, EventModuleStats, RestaurantEvent, RestaurantEventStatus } from "@/types";
import { CalendarPlus, ChevronDown, Copy, Download, Pencil, Plus, RefreshCw, Search, Ticket, Trash2, Users, X } from "lucide-react";

const statusStyle: Record<RestaurantEventStatus, string> = {
  DRAFT: "bg-neutral-100 text-neutral-600",
  PUBLISHED: "bg-emerald-50 text-emerald-700",
  UNPUBLISHED: "bg-amber-50 text-amber-700",
  CANCELLED: "bg-rose-50 text-rose-600",
  COMPLETED: "bg-neutral-100 text-neutral-600",
};

const CATEGORIES = [
  { value: "LIVE_MUSIC", label: "Live music" },
  { value: "DJ_NIGHT", label: "DJ night" },
  { value: "CLUB_NIGHT", label: "Club night" },
  { value: "COMEDY", label: "Comedy" },
  { value: "SPECIAL_DINING", label: "Special dining" },
  { value: "BRUNCH", label: "Brunch" },
  { value: "THEME_NIGHT", label: "Theme night" },
  { value: "FESTIVAL", label: "Festival" },
  { value: "PRIVATE_EVENT", label: "Private event" },
  { value: "OTHER", label: "Other" },
] as const;

type TicketDraft = {
  key: string;
  id?: string;
  name: string;
  price: string;
  capacity: string;
  maxPerBooking: string;
};

type PackageDraft = {
  key: string;
  id?: string;
  name: string;
  price: string;
  capacity: string;
  guestCount: string;
};

type EventFormState = {
  title: string;
  shortDescription: string;
  subtitle: string;
  description: string;
  category: string;
  posterUrl: string;
  videoUrl: string;
  startsAt: string;
  endsAt: string;
  venueLabel: string;
  highlights: string;
  termsAndConditions: string;
  contactPhone: string;
  contactEmail: string;
  publish: boolean;
};

type ApiMeta = {
  guestMenuEnabled?: boolean;
  guestMenuAutoEnabled?: boolean;
};

async function request<T>(url: string, init?: RequestInit): Promise<{ data: T; meta?: ApiMeta }> {
  const response = await fetch(url, {
    cache: "no-store",
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const result = await response.json() as { success: boolean; data?: T; error?: string; meta?: ApiMeta };
  if (!response.ok || !result.success) throw new Error(result.error ?? "Request failed");
  return { data: result.data as T, meta: result.meta };
}

function toLocalInputValue(iso?: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromLocalInputValue(value: string) {
  return new Date(value).toISOString();
}

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function computeStats(events: RestaurantEvent[], bookings: EventBooking[]): EventModuleStats {
  const now = new Date().toISOString();
  const active = bookings.filter((b) => b.status !== "CANCELLED");
  const revenue = active
    .filter((b) => b.paymentStatus === "PAID" || b.paymentStatus === "NOT_REQUIRED" || b.totalAmount === 0)
    .reduce((sum, b) => sum + b.totalAmount, 0);
  return {
    totalEvents: events.length,
    upcomingEvents: events.filter((e) => e.status === "PUBLISHED" && e.startsAt >= now).length,
    publishedEvents: events.filter((e) => e.status === "PUBLISHED").length,
    totalBookings: active.length,
    ticketsSold: active.reduce((sum, b) => sum + b.quantity, 0),
    eventRevenue: revenue,
  };
}

function newTicketDraft(partial?: Partial<TicketDraft>): TicketDraft {
  return {
    key: partial?.key ?? `ticket-${crypto.randomUUID()}`,
    id: partial?.id,
    name: partial?.name ?? "General Admission",
    price: partial?.price ?? "499",
    capacity: partial?.capacity ?? "100",
    maxPerBooking: partial?.maxPerBooking ?? "4",
  };
}

function newPackageDraft(partial?: Partial<PackageDraft>): PackageDraft {
  return {
    key: partial?.key ?? `package-${crypto.randomUUID()}`,
    id: partial?.id,
    name: partial?.name ?? "",
    price: partial?.price ?? "",
    capacity: partial?.capacity ?? "",
    guestCount: partial?.guestCount ?? "6",
  };
}

function blankForm(): EventFormState {
  return {
    title: "",
    shortDescription: "",
    subtitle: "Live DJ • Music • Food • Drinks",
    description: "",
    category: "CLUB_NIGHT",
    posterUrl: "",
    videoUrl: "",
    startsAt: toLocalInputValue(new Date(Date.now() + 86400000).toISOString()),
    endsAt: "",
    venueLabel: "",
    highlights: "",
    termsAndConditions: "",
    contactPhone: "",
    contactEmail: "",
    publish: true,
  };
}

function formFromEvent(event: RestaurantEvent): EventFormState {
  return {
    title: event.title,
    shortDescription: event.shortDescription ?? "",
    subtitle: event.subtitle ?? "",
    description: event.description ?? "",
    category: event.category ?? "OTHER",
    posterUrl: event.posterUrl ?? "",
    videoUrl: event.videoUrl ?? "",
    startsAt: toLocalInputValue(event.startsAt),
    endsAt: toLocalInputValue(event.endsAt),
    venueLabel: event.venueLabel ?? "",
    highlights: (event.highlights ?? []).join("\n"),
    termsAndConditions: event.termsAndConditions ?? "",
    contactPhone: event.contactPhone ?? "",
    contactEmail: event.contactEmail ?? "",
    publish: event.status === "PUBLISHED",
  };
}

function ticketsFromEvent(event: RestaurantEvent): TicketDraft[] {
  if (!event.ticketTiers.length) return [newTicketDraft()];
  return event.ticketTiers.map((tier) => newTicketDraft({
    id: tier.id,
    name: tier.name,
    price: String(tier.price),
    capacity: String(tier.capacity),
    maxPerBooking: String(tier.maxPerBooking ?? 4),
  }));
}

function packagesFromEvent(event: RestaurantEvent): PackageDraft[] {
  if (!event.tablePackages.length) return [];
  return event.tablePackages.map((pkg) => newPackageDraft({
    id: pkg.id,
    name: pkg.name,
    price: String(pkg.price),
    capacity: String(pkg.capacity),
    guestCount: String(pkg.guestCount ?? 6),
  }));
}

export default function EventsManager({
  initialEvents,
  initialBookings,
  initialEnabled,
}: {
  initialEvents: RestaurantEvent[];
  initialBookings: EventBooking[];
  initialEnabled: boolean;
}) {
  const [events, setEvents] = useState(initialEvents);
  const [bookings, setBookings] = useState(initialBookings);
  const [enabled, setEnabled] = useState(initialEnabled);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"error" | "success">("error");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<EventFormState>(blankForm);
  const [tickets, setTickets] = useState<TicketDraft[]>([newTicketDraft()]);
  const [packages, setPackages] = useState<PackageDraft[]>([]);

  const stats = useMemo(() => computeStats(events, bookings), [events, bookings]);
  const editingEvent = editingId ? events.find((event) => event.id === editingId) ?? null : null;
  const selectedEvent = selectedEventId ? events.find((event) => event.id === selectedEventId) ?? null : null;

  const bookingsByEventId = useMemo(() => {
    const map = new Map<string, EventBooking[]>();
    for (const booking of bookings) {
      const list = map.get(booking.eventId) ?? [];
      list.push(booking);
      map.set(booking.eventId, list);
    }
    return map;
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    const scoped = selectedEventId
      ? bookings.filter((booking) => booking.eventId === selectedEventId)
      : bookings;
    const q = query.trim().toLowerCase();
    if (!q) return scoped;
    return scoped.filter((booking) =>
      [booking.customerName, booking.customerPhone, booking.customerEmail, booking.bookingReference, booking.eventTitleSnapshot, booking.tierOrPackageName]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q)),
    );
  }, [bookings, query, selectedEventId]);

  const toggleEventSelection = (eventId: string) => {
    setSelectedEventId((current) => (current === eventId ? null : eventId));
    setQuery("");
  };

  const showMessage = (text: string, tone: "error" | "success" = "error") => {
    setMessage(text);
    setMessageTone(tone);
  };

  const applyGuestMeta = (meta?: ApiMeta, fallback?: string) => {
    if (typeof meta?.guestMenuEnabled === "boolean") setEnabled(meta.guestMenuEnabled);
    if (meta?.guestMenuAutoEnabled) {
      showMessage("Guest QR Events was OFF — turned ON so guests can see this published event.", "success");
      return;
    }
    if (fallback) showMessage(fallback, "success");
  };

  const resetCreateForm = () => {
    setEditingId(null);
    setForm(blankForm());
    setTickets([newTicketDraft()]);
    setPackages([]);
  };

  const startEdit = (event: RestaurantEvent) => {
    setEditingId(event.id);
    setForm(formFromEvent(event));
    setTickets(ticketsFromEvent(event));
    setPackages(packagesFromEvent(event));
    showMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const startDuplicate = (event: RestaurantEvent) => {
    setEditingId(null);
    setForm({
      ...formFromEvent(event),
      title: `${event.title} (copy)`,
      startsAt: toLocalInputValue(new Date(Date.now() + 86400000).toISOString()),
      endsAt: "",
      publish: true,
    });
    setTickets(ticketsFromEvent(event).map((tier) => newTicketDraft({
      name: tier.name,
      price: tier.price,
      capacity: tier.capacity,
      maxPerBooking: tier.maxPerBooking,
    })));
    setPackages(packagesFromEvent(event).map((pkg) => newPackageDraft({
      name: pkg.name,
      price: pkg.price,
      capacity: pkg.capacity,
      guestCount: pkg.guestCount,
    })));
    showMessage("Duplicated as a new draft — update dates and create when ready.", "success");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const refresh = async (options?: { clearMessage?: boolean }) => {
    if (options?.clearMessage !== false) showMessage("");
    try {
      const [nextEvents, nextBookings, settings] = await Promise.all([
        request<RestaurantEvent[]>("/api/events"),
        request<EventBooking[]>("/api/events/bookings"),
        request<{ enabled: boolean }>("/api/admin/events-settings"),
      ]);
      setEvents(nextEvents.data);
      setBookings(nextBookings.data);
      setEnabled(settings.data.enabled);
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Unable to refresh events.");
    }
  };

  const toggleEnabled = async (next: boolean) => {
    setToggling(true);
    showMessage("");
    try {
      const settings = await request<{ enabled: boolean }>("/api/admin/events-settings", {
        method: "PATCH",
        body: JSON.stringify({ enabled: next }),
      });
      setEnabled(settings.data.enabled);
      showMessage(
        settings.data.enabled
          ? "Events is ON — guests will see the Events button above Surprise me."
          : "Events is OFF — hidden from guests. Your event data is kept.",
        "success",
      );
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Unable to update Events setting.");
    } finally {
      setToggling(false);
    }
  };

  const buildTicketPayload = () =>
    tickets
      .map((tier) => ({
        id: tier.id,
        name: tier.name.trim() || "General Admission",
        price: Number(tier.price || 0),
        capacity: Number(tier.capacity || 0),
        maxPerBooking: Number(tier.maxPerBooking || 4),
      }))
      .filter((tier) => tier.name);

  const buildPackagePayload = () =>
    packages
      .filter((pkg) => pkg.name.trim())
      .map((pkg) => ({
        id: pkg.id,
        name: pkg.name.trim(),
        price: Number(pkg.price || 0),
        capacity: Number(pkg.capacity || 1),
        guestCount: Number(pkg.guestCount || 6),
      }));

  const buildEventBody = () => ({
    title: form.title,
    shortDescription: form.shortDescription || undefined,
    subtitle: form.subtitle || undefined,
    description: form.description || undefined,
    category: form.category,
    posterUrl: form.posterUrl || undefined,
    videoUrl: form.videoUrl || undefined,
    startsAt: fromLocalInputValue(form.startsAt),
    endsAt: form.endsAt ? fromLocalInputValue(form.endsAt) : editingId ? null : undefined,
    venueLabel: form.venueLabel || undefined,
    highlights: form.highlights.split("\n").map((line) => line.trim()).filter(Boolean),
    termsAndConditions: form.termsAndConditions || undefined,
    contactPhone: form.contactPhone || undefined,
    contactEmail: form.contactEmail || undefined,
    ticketTiers: buildTicketPayload(),
    tablePackages: buildPackagePayload(),
    publish: form.publish,
  });

  const saveEvent = async (event: FormEvent) => {
    event.preventDefault();
    if (!buildTicketPayload().length && !buildPackagePayload().length) {
      showMessage("Add at least one ticket category or table package.");
      return;
    }
    setSaving(true);
    showMessage("");
    try {
      const body = buildEventBody();
      if (editingId) {
        const result = await request<RestaurantEvent>(`/api/events/${encodeURIComponent(editingId)}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
        applyGuestMeta(result.meta, "Event updated.");
      } else {
        const result = await request<RestaurantEvent>("/api/events", {
          method: "POST",
          body: JSON.stringify(body),
        });
        applyGuestMeta(result.meta, "Event created.");
      }
      resetCreateForm();
      await refresh({ clearMessage: false });
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Unable to save event.");
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (event: RestaurantEvent, status: RestaurantEventStatus) => {
    setBusyId(event.id);
    showMessage("");
    try {
      const result = await request<RestaurantEvent>(`/api/events/${encodeURIComponent(event.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      applyGuestMeta(result.meta, `Event marked ${status.toLowerCase()}.`);
      await refresh({ clearMessage: false });
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Unable to update event.");
    } finally {
      setBusyId(null);
    }
  };

  const changeBookingStatus = async (booking: EventBooking, status: EventBooking["status"]) => {
    setBusyId(booking.id);
    showMessage("");
    try {
      await request<EventBooking>(`/api/events/bookings/${encodeURIComponent(booking.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await refresh();
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Unable to update booking.");
    } finally {
      setBusyId(null);
    }
  };

  const markPaidOffline = async (booking: EventBooking) => {
    setBusyId(booking.id);
    showMessage("");
    try {
      await request<EventBooking>(`/api/events/bookings/${encodeURIComponent(booking.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ paymentStatus: "PAID" }),
      });
      await refresh();
    } catch (error) {
      showMessage(error instanceof Error ? error.message : "Unable to update payment.");
    } finally {
      setBusyId(null);
    }
  };

  const exportCsv = () => {
    const rows = [
      ["Reference", "Event", "Guest", "Phone", "Email", "Option", "Qty", "Amount", "Status", "Payment", "Created"].join(","),
      ...filteredBookings.map((booking) =>
        [
          booking.bookingReference,
          booking.eventTitleSnapshot,
          booking.customerName,
          booking.customerPhone,
          booking.customerEmail ?? "",
          booking.tierOrPackageName,
          booking.quantity,
          booking.totalAmount,
          booking.status,
          booking.paymentStatus,
          booking.createdAt,
        ].map((value) => `"${String(value).replaceAll('"', '""')}"`).join(","),
      ),
    ];
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    const slug = selectedEvent
      ? selectedEvent.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40)
      : "all";
    anchor.download = `event-bookings-${slug}-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const updateTicket = (key: string, patch: Partial<TicketDraft>) => {
    setTickets((current) => current.map((tier) => (tier.key === key ? { ...tier, ...patch } : tier)));
  };

  const updatePackage = (key: string, patch: Partial<PackageDraft>) => {
    setPackages((current) => current.map((pkg) => (pkg.key === key ? { ...pkg, ...patch } : pkg)));
  };

  const renderBookingCard = (booking: EventBooking, options?: { compact?: boolean }) => {
    const actions =
      booking.status === "PENDING"
        ? (["CONFIRMED", "CANCELLED"] as const)
        : booking.status === "CONFIRMED"
          ? (["CHECKED_IN", "CANCELLED"] as const)
          : [];
    return (
      <article key={booking.id} className={`rounded-2xl border border-neutral-200 bg-white ${options?.compact ? "p-3" : "p-4"}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-bold text-neutral-900">{booking.customerName}</h3>
            <p className="text-sm text-neutral-500">
              {booking.customerPhone}
              {booking.customerEmail ? ` · ${booking.customerEmail}` : ""}
            </p>
            <p className="mt-1 text-sm text-neutral-600">
              {options?.compact ? null : <>{booking.eventTitleSnapshot} · </>}
              {booking.tierOrPackageName} × {booking.quantity}
              {booking.kind === "TABLE_PACKAGE" && booking.guestCount ? ` · ${booking.guestCount} guests` : ""}
            </p>
            <p className="mt-1 font-mono text-xs text-neutral-500">{booking.bookingReference}</p>
          </div>
          <div className="text-right">
            <p className="text-sm font-semibold text-neutral-800">₹{booking.totalAmount.toFixed(0)}</p>
            <p className="text-xs text-neutral-500">{booking.status.replace("_", " ")} · {booking.paymentStatus.replace("_", " ")}</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {actions.map((status) => (
            <button
              key={status}
              type="button"
              disabled={busyId === booking.id}
              onClick={() => void changeBookingStatus(booking, status)}
              className="h-8 rounded-lg border border-neutral-300 px-3 text-xs font-semibold text-neutral-700 disabled:opacity-50"
            >
              {status === "CHECKED_IN" ? "Check in" : status === "CONFIRMED" ? "Confirm" : "Cancel"}
            </button>
          ))}
          {booking.paymentStatus === "UNPAID" && booking.totalAmount > 0 && (
            <button
              type="button"
              disabled={busyId === booking.id}
              onClick={() => void markPaidOffline(booking)}
              className="h-8 rounded-lg border border-emerald-200 px-3 text-xs font-semibold text-emerald-700 disabled:opacity-50"
            >
              Mark paid (offline)
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900 sm:text-3xl">Events</h1>
          <p className="mt-1 max-w-2xl text-sm text-neutral-500">
            Promote upcoming events and manage bookings directly through your digital menu.
          </p>
        </div>
        <button type="button" onClick={() => void refresh()} aria-label="Refresh events" className="grid h-10 w-10 place-items-center rounded-xl border border-neutral-300 text-neutral-700">
          <RefreshCw className="h-4 w-4" />
        </button>
      </header>

      <section className={`rounded-2xl border p-4 sm:p-5 ${enabled ? "border-emerald-200 bg-emerald-50/70" : "border-amber-300 bg-amber-50"}`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-neutral-900">Show on guest QR menu</h2>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${enabled ? "bg-emerald-600 text-white" : "bg-amber-600 text-white"}`}>
                {enabled ? "Visible to guests" : "Hidden from guests"}
              </span>
            </div>
            <p className="mt-1 text-sm text-neutral-600">
              {enabled
                ? "Guests see a floating Events button above Surprise me on the QR menu when this is ON."
                : "Turn this ON or publish an event — we auto-enable guest Events when you publish so restaurants don’t miss bookings."}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            disabled={toggling}
            onClick={() => void toggleEnabled(!enabled)}
            className={`relative h-8 w-14 shrink-0 rounded-full transition ${enabled ? "bg-emerald-600" : "bg-neutral-400"} disabled:opacity-50`}
          >
            <span className={`absolute top-1 h-6 w-6 rounded-full bg-white transition ${enabled ? "left-7" : "left-1"}`} />
          </button>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {[
          { label: "Total events", value: stats.totalEvents },
          { label: "Upcoming", value: stats.upcomingEvents },
          { label: "Published", value: stats.publishedEvents },
          { label: "Bookings", value: stats.totalBookings },
          { label: "Tickets sold", value: stats.ticketsSold },
          { label: "Event revenue", value: `₹${stats.eventRevenue.toFixed(0)}` },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{card.label}</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-neutral-900">{card.value}</p>
          </div>
        ))}
      </section>
      <p className="text-xs text-neutral-500">Event revenue is tracked separately from food & beverage POS sales.</p>

      {message && (
        <p role="alert" className={`text-sm ${messageTone === "success" ? "text-emerald-700" : "text-rose-600"}`}>
          {message}
        </p>
      )}

      <form onSubmit={saveEvent} className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {editingId ? <Pencil className="h-4 w-4 text-neutral-700" /> : <CalendarPlus className="h-4 w-4 text-neutral-700" />}
            <h2 className="text-sm font-bold text-neutral-900">
              {editingId ? `Edit event${editingEvent ? ` — ${editingEvent.title}` : ""}` : "Create event"}
            </h2>
          </div>
          {editingId && (
            <button type="button" onClick={resetCreateForm} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 px-3 text-xs font-semibold text-neutral-700">
              <X className="h-3.5 w-3.5" /> Cancel edit
            </button>
          )}
        </div>
        {editingEvent?.status === "COMPLETED" && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            This event is completed. Update the start/end times to the future and keep “Publish” checked to make it upcoming again — or use Duplicate as new.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-neutral-500 sm:col-span-2">Event name<input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm" placeholder="Friday Night Live" /></label>
          <label className="text-xs text-neutral-500 sm:col-span-2">Short description<input value={form.shortDescription} onChange={(e) => setForm({ ...form, shortDescription: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm" maxLength={280} /></label>
          <label className="text-xs text-neutral-500">Category
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm">
              {CATEGORIES.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
            </select>
          </label>
          <label className="text-xs text-neutral-500">Subtitle<input value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm" /></label>
          <label className="text-xs text-neutral-500">Starts<input required type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm" /></label>
          <label className="text-xs text-neutral-500">Ends (optional)<input type="datetime-local" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm" /></label>
          <label className="text-xs text-neutral-500">Venue<input value={form.venueLabel} onChange={(e) => setForm({ ...form, venueLabel: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm" /></label>
          <label className="text-xs text-neutral-500">Poster URL<input value={form.posterUrl} onChange={(e) => setForm({ ...form, posterUrl: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm" placeholder="https://..." /></label>
          <label className="text-xs text-neutral-500">Promo video URL<input value={form.videoUrl} onChange={(e) => setForm({ ...form, videoUrl: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm" placeholder="https://..." /></label>
          <label className="text-xs text-neutral-500">Contact phone<input value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm" /></label>
          <label className="text-xs text-neutral-500">Contact email<input type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm" /></label>
          <label className="text-xs text-neutral-500 sm:col-span-2">Full description<textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} className="mt-1 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm" /></label>
          <label className="text-xs text-neutral-500 sm:col-span-2">Highlights (one per line)<textarea value={form.highlights} onChange={(e) => setForm({ ...form, highlights: e.target.value })} rows={3} className="mt-1 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm" placeholder={"Live DJ\nComplimentary welcome drink"} /></label>
          <label className="text-xs text-neutral-500 sm:col-span-2">Terms and conditions<textarea value={form.termsAndConditions} onChange={(e) => setForm({ ...form, termsAndConditions: e.target.value })} rows={3} className="mt-1 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm" /></label>
        </div>

        <div className="space-y-3 rounded-xl border border-neutral-200 bg-neutral-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Ticket categories</p>
            <button
              type="button"
              onClick={() => setTickets((current) => [...current, newTicketDraft({ name: "", price: "", capacity: "", maxPerBooking: "4" })])}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-neutral-300 bg-white px-2.5 text-xs font-semibold text-neutral-700"
            >
              <Plus className="h-3.5 w-3.5" /> Add more
            </button>
          </div>
          {tickets.map((tier, index) => (
            <div key={tier.key} className="grid gap-3 rounded-xl border border-neutral-200 bg-white p-3 sm:grid-cols-4">
              <div className="flex items-center justify-between sm:col-span-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">Ticket {index + 1}</p>
                {tickets.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Remove ticket ${index + 1}`}
                    onClick={() => setTickets((current) => current.filter((item) => item.key !== tier.key))}
                    className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                )}
              </div>
              <label className="text-xs text-neutral-500">Name<input value={tier.name} onChange={(e) => updateTicket(tier.key, { name: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm" placeholder="Adults / Kids / VIP entry" /></label>
              <label className="text-xs text-neutral-500">Price (₹)<input type="number" min={0} value={tier.price} onChange={(e) => updateTicket(tier.key, { price: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm" /></label>
              <label className="text-xs text-neutral-500">Quantity<input type="number" min={0} value={tier.capacity} onChange={(e) => updateTicket(tier.key, { capacity: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm" /></label>
              <label className="text-xs text-neutral-500">Max / booking<input type="number" min={1} value={tier.maxPerBooking} onChange={(e) => updateTicket(tier.key, { maxPerBooking: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm" /></label>
            </div>
          ))}
        </div>

        <div className="space-y-3 rounded-xl border border-dashed border-neutral-300 bg-neutral-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Optional table / VIP packages</p>
            <button
              type="button"
              onClick={() => setPackages((current) => [...current, newPackageDraft()])}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-neutral-300 bg-white px-2.5 text-xs font-semibold text-neutral-700"
            >
              <Plus className="h-3.5 w-3.5" /> Add more
            </button>
          </div>
          {packages.length === 0 && (
            <p className="text-xs text-neutral-500">No table packages yet. Add VIP tables or bottle service packages if you offer them.</p>
          )}
          {packages.map((pkg, index) => (
            <div key={pkg.key} className="grid gap-3 rounded-xl border border-neutral-200 bg-white p-3 sm:grid-cols-4">
              <div className="flex items-center justify-between sm:col-span-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">Package {index + 1}</p>
                <button
                  type="button"
                  aria-label={`Remove package ${index + 1}`}
                  onClick={() => setPackages((current) => current.filter((item) => item.key !== pkg.key))}
                  className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              </div>
              <label className="text-xs text-neutral-500">Name<input value={pkg.name} onChange={(e) => updatePackage(pkg.key, { name: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm" placeholder="VIP table" /></label>
              <label className="text-xs text-neutral-500">Price (₹)<input type="number" min={0} value={pkg.price} onChange={(e) => updatePackage(pkg.key, { price: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm" /></label>
              <label className="text-xs text-neutral-500">Packages<input type="number" min={0} value={pkg.capacity} onChange={(e) => updatePackage(pkg.key, { capacity: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm" /></label>
              <label className="text-xs text-neutral-500">Guests<input type="number" min={1} value={pkg.guestCount} onChange={(e) => updatePackage(pkg.key, { guestCount: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm" /></label>
            </div>
          ))}
        </div>

        <label className="flex items-center gap-2 text-sm text-neutral-700">
          <input type="checkbox" checked={form.publish} onChange={(e) => setForm({ ...form, publish: e.target.checked })} className="rounded border-neutral-300" />
          {editingId ? "Published / visible to guests" : "Publish immediately"}
        </label>

        <button type="submit" disabled={saving} className="h-10 rounded-xl bg-neutral-900 px-4 text-sm font-semibold text-white disabled:opacity-50">
          {saving ? "Saving…" : editingId ? "Save changes" : "Create event"}
        </button>
      </form>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-sm font-bold uppercase tracking-wide text-neutral-500">Your events</h2>
          <p className="text-xs text-neutral-500">Click an event to see who registered.</p>
        </div>
        {events.map((event) => {
          const actions: { status: RestaurantEventStatus; label: string }[] =
            event.status === "DRAFT" || event.status === "UNPUBLISHED"
              ? [{ status: "PUBLISHED", label: "Publish" }, { status: "CANCELLED", label: "Cancel" }]
              : event.status === "PUBLISHED"
                ? [{ status: "UNPUBLISHED", label: "Unpublish" }, { status: "COMPLETED", label: "Complete" }, { status: "CANCELLED", label: "Cancel" }]
                : event.status === "COMPLETED"
                  ? [{ status: "PUBLISHED", label: "Republish" }, { status: "UNPUBLISHED", label: "Unpublish" }]
                  : [];
          const eventBookings = bookingsByEventId.get(event.id) ?? [];
          const activeCount = eventBookings.filter((booking) => booking.status !== "CANCELLED").length;
          const expanded = selectedEventId === event.id;
          const selectedOrEditing = expanded || editingId === event.id;
          return (
            <article
              key={event.id}
              className={`rounded-2xl border bg-neutral-50 p-4 sm:p-5 ${selectedOrEditing ? "border-neutral-900 shadow-sm" : "border-neutral-200"}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => toggleEventSelection(event.id)}
                  aria-expanded={expanded}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-bold text-neutral-900">{event.title}</h3>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusStyle[event.status]}`}>{event.status}</span>
                    {event.category && <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-neutral-600">{event.category.replaceAll("_", " ")}</span>}
                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-neutral-700">
                      <Users className="h-3 w-3" />
                      {activeCount} guest{activeCount === 1 ? "" : "s"}
                    </span>
                    <ChevronDown className={`h-4 w-4 text-neutral-400 transition ${expanded ? "rotate-180" : ""}`} />
                  </div>
                  {(event.shortDescription || event.subtitle) && <p className="mt-1 text-sm text-neutral-500">{event.shortDescription || event.subtitle}</p>}
                  <p className="mt-2 text-sm text-neutral-600">{formatWhen(event.startsAt)}</p>
                  <p className="mt-1 text-xs text-neutral-500">
                    {event.ticketTiers.length} ticket categor{event.ticketTiers.length === 1 ? "y" : "ies"}
                    {event.tablePackages.length > 0 ? ` · ${event.tablePackages.length} table package${event.tablePackages.length === 1 ? "" : "s"}` : ""}
                  </p>
                </button>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => toggleEventSelection(event.id)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold ${expanded ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100"}`}
                  >
                    <Users className="h-3.5 w-3.5" /> {expanded ? "Hide guests" : "View guests"}
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(event)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-800 hover:bg-neutral-100"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => startDuplicate(event)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-800 hover:bg-neutral-100"
                  >
                    <Copy className="h-3.5 w-3.5" /> Duplicate as new
                  </button>
                </div>
              </div>
              {actions.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-neutral-200 pt-4">
                  {actions.map((action) => (
                    <button key={action.status} type="button" disabled={busyId === event.id} onClick={() => void changeStatus(event, action.status)} className={`h-9 rounded-lg border px-3 text-xs font-semibold disabled:opacity-50 ${action.status === "CANCELLED" ? "border-rose-200 text-rose-600" : "border-neutral-300 text-neutral-700 hover:bg-neutral-100"}`}>
                      {action.label}
                    </button>
                  ))}
                </div>
              )}
              {expanded && (
                <div className="mt-4 space-y-3 border-t border-neutral-200 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">Registered guests</p>
                      <p className="mt-0.5 text-xs text-neutral-500">
                        {eventBookings.length === 0
                          ? "No registrations yet for this event."
                          : `${eventBookings.length} booking${eventBookings.length === 1 ? "" : "s"} · ${activeCount} active`}
                      </p>
                    </div>
                  </div>
                  {eventBookings.length > 0 ? (
                    <div className="space-y-2">
                      {eventBookings.map((booking) => renderBookingCard(booking, { compact: true }))}
                    </div>
                  ) : (
                    <p className="rounded-xl border border-dashed border-neutral-300 bg-white p-6 text-center text-sm text-neutral-500">
                      No one has registered for this event yet.
                    </p>
                  )}
                </div>
              )}
            </article>
          );
        })}
        {events.length === 0 && <p className="rounded-2xl border border-dashed border-neutral-300 p-10 text-center text-sm text-neutral-500">No events yet.</p>}
      </section>

      <section id="guest-list" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Ticket className="h-4 w-4 text-neutral-700" />
              <h2 className="text-sm font-bold uppercase tracking-wide text-neutral-500">Guest list / bookings</h2>
            </div>
            <p className="mt-1 text-xs text-neutral-500">
              {selectedEvent
                ? `Showing guests for “${selectedEvent.title}”.`
                : "Select an event above to focus its guest list, or browse all bookings here."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selectedEventId && (
              <button
                type="button"
                onClick={() => setSelectedEventId(null)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-neutral-300 px-3 text-xs font-semibold text-neutral-700"
              >
                <X className="h-3.5 w-3.5" /> Show all
              </button>
            )}
            <label className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search guests…" className="h-9 rounded-xl border border-neutral-300 bg-white pl-9 pr-3 text-sm" />
            </label>
            <button type="button" onClick={exportCsv} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-neutral-300 px-3 text-xs font-semibold text-neutral-700">
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>
        </div>

        {filteredBookings.map((booking) => renderBookingCard(booking))}
        {filteredBookings.length === 0 && (
          <p className="rounded-2xl border border-dashed border-neutral-300 p-8 text-center text-sm text-neutral-500">
            {selectedEvent
              ? query.trim()
                ? "No guests match this search for the selected event."
                : "No registrations for this event yet."
              : query.trim()
                ? "No bookings match."
                : "No bookings yet."}
          </p>
        )}
      </section>
    </div>
  );
}
