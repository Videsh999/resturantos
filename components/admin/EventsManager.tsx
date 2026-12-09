"use client";

import { FormEvent, useMemo, useState } from "react";
import type { EventBooking, EventModuleStats, RestaurantEvent, RestaurantEventStatus } from "@/types";
import { CalendarPlus, Download, RefreshCw, Search, Ticket } from "lucide-react";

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

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const result = await response.json() as { success: boolean; data?: T; error?: string };
  if (!response.ok || !result.success) throw new Error(result.error ?? "Request failed");
  return result.data as T;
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
  const [busyId, setBusyId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [query, setQuery] = useState("");
  const [form, setForm] = useState({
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
    ticketName: "General Admission",
    ticketPrice: "499",
    ticketCapacity: "100",
    ticketMax: "4",
    packageName: "",
    packagePrice: "",
    packageCapacity: "",
    packageGuests: "6",
    publish: true,
  });

  const stats = useMemo(() => computeStats(events, bookings), [events, bookings]);

  const filteredBookings = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return bookings;
    return bookings.filter((booking) =>
      [booking.customerName, booking.customerPhone, booking.customerEmail, booking.bookingReference, booking.eventTitleSnapshot, booking.tierOrPackageName]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(q)),
    );
  }, [bookings, query]);

  const refresh = async () => {
    setMessage("");
    try {
      const [nextEvents, nextBookings, settings] = await Promise.all([
        request<RestaurantEvent[]>("/api/events"),
        request<EventBooking[]>("/api/events/bookings"),
        request<{ enabled: boolean }>("/api/admin/events-settings"),
      ]);
      setEvents(nextEvents);
      setBookings(nextBookings);
      setEnabled(settings.enabled);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to refresh events.");
    }
  };

  const toggleEnabled = async (next: boolean) => {
    setToggling(true);
    setMessage("");
    try {
      const settings = await request<{ enabled: boolean }>("/api/admin/events-settings", {
        method: "PATCH",
        body: JSON.stringify({ enabled: next }),
      });
      setEnabled(settings.enabled);
      setMessage(settings.enabled
        ? "Events is ON — guests will see Events on the QR menu."
        : "Events is OFF — hidden from guests. Your event data is kept.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to update Events setting.");
    } finally {
      setToggling(false);
    }
  };

  const createEvent = async (event: FormEvent) => {
    event.preventDefault();
    setCreating(true);
    setMessage("");
    try {
      const ticketTiers = [{
        name: form.ticketName.trim() || "General Admission",
        price: Number(form.ticketPrice || 0),
        capacity: Number(form.ticketCapacity || 0),
        maxPerBooking: Number(form.ticketMax || 4),
      }];
      const tablePackages = form.packageName.trim()
        ? [{
            name: form.packageName.trim(),
            price: Number(form.packagePrice || 0),
            capacity: Number(form.packageCapacity || 1),
            guestCount: Number(form.packageGuests || 6),
          }]
        : [];

      await request<RestaurantEvent>("/api/events", {
        method: "POST",
        body: JSON.stringify({
          title: form.title,
          shortDescription: form.shortDescription || undefined,
          subtitle: form.subtitle || undefined,
          description: form.description || undefined,
          category: form.category,
          posterUrl: form.posterUrl || undefined,
          videoUrl: form.videoUrl || undefined,
          startsAt: fromLocalInputValue(form.startsAt),
          endsAt: form.endsAt ? fromLocalInputValue(form.endsAt) : undefined,
          venueLabel: form.venueLabel || undefined,
          highlights: form.highlights.split("\n").map((line) => line.trim()).filter(Boolean),
          termsAndConditions: form.termsAndConditions || undefined,
          contactPhone: form.contactPhone || undefined,
          contactEmail: form.contactEmail || undefined,
          ticketTiers,
          tablePackages,
          publish: form.publish,
        }),
      });
      setForm((current) => ({ ...current, title: "", shortDescription: "", description: "", posterUrl: "", videoUrl: "", highlights: "", termsAndConditions: "" }));
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to create event.");
    } finally {
      setCreating(false);
    }
  };

  const changeStatus = async (event: RestaurantEvent, status: RestaurantEventStatus) => {
    setBusyId(event.id);
    setMessage("");
    try {
      await request<RestaurantEvent>(`/api/events/${encodeURIComponent(event.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to update event.");
    } finally {
      setBusyId(null);
    }
  };

  const changeBookingStatus = async (booking: EventBooking, status: EventBooking["status"]) => {
    setBusyId(booking.id);
    setMessage("");
    try {
      await request<EventBooking>(`/api/events/bookings/${encodeURIComponent(booking.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to update booking.");
    } finally {
      setBusyId(null);
    }
  };

  const markPaidOffline = async (booking: EventBooking) => {
    setBusyId(booking.id);
    setMessage("");
    try {
      await request<EventBooking>(`/api/events/bookings/${encodeURIComponent(booking.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ paymentStatus: "PAID" }),
      });
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to update payment.");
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
    anchor.download = `event-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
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

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
        <div>
          <h2 className="text-sm font-bold text-neutral-900">Show on guest QR menu</h2>
          <p className="mt-1 text-sm text-neutral-500">
            When ON, guests see Events on the QR menu. When OFF, Events stays hidden but your data is kept.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          disabled={toggling}
          onClick={() => void toggleEnabled(!enabled)}
          className={`relative h-8 w-14 rounded-full transition ${enabled ? "bg-emerald-600" : "bg-neutral-300"} disabled:opacity-50`}
        >
          <span className={`absolute top-1 h-6 w-6 rounded-full bg-white transition ${enabled ? "left-7" : "left-1"}`} />
        </button>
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

      {message && <p role="alert" className="text-sm text-rose-600">{message}</p>}

      <form onSubmit={createEvent} className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <CalendarPlus className="h-4 w-4 text-neutral-700" />
          <h2 className="text-sm font-bold text-neutral-900">Create event</h2>
        </div>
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

        <div className="grid gap-3 rounded-xl border border-neutral-200 bg-neutral-50 p-3 sm:grid-cols-4">
          <p className="sm:col-span-4 text-xs font-semibold uppercase tracking-wide text-neutral-500">Ticket category</p>
          <label className="text-xs text-neutral-500">Name<input value={form.ticketName} onChange={(e) => setForm({ ...form, ticketName: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm" /></label>
          <label className="text-xs text-neutral-500">Price (₹)<input type="number" min={0} value={form.ticketPrice} onChange={(e) => setForm({ ...form, ticketPrice: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm" /></label>
          <label className="text-xs text-neutral-500">Quantity<input type="number" min={0} value={form.ticketCapacity} onChange={(e) => setForm({ ...form, ticketCapacity: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm" /></label>
          <label className="text-xs text-neutral-500">Max / booking<input type="number" min={1} value={form.ticketMax} onChange={(e) => setForm({ ...form, ticketMax: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm" /></label>
        </div>

        <div className="grid gap-3 rounded-xl border border-dashed border-neutral-300 bg-neutral-50 p-3 sm:grid-cols-4">
          <p className="sm:col-span-4 text-xs font-semibold uppercase tracking-wide text-neutral-500">Optional table / VIP package</p>
          <label className="text-xs text-neutral-500">Name<input value={form.packageName} onChange={(e) => setForm({ ...form, packageName: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm" placeholder="VIP table" /></label>
          <label className="text-xs text-neutral-500">Price (₹)<input type="number" min={0} value={form.packagePrice} onChange={(e) => setForm({ ...form, packagePrice: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm" /></label>
          <label className="text-xs text-neutral-500">Packages<input type="number" min={0} value={form.packageCapacity} onChange={(e) => setForm({ ...form, packageCapacity: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm" /></label>
          <label className="text-xs text-neutral-500">Guests<input type="number" min={1} value={form.packageGuests} onChange={(e) => setForm({ ...form, packageGuests: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-white px-3 text-sm" /></label>
        </div>

        <label className="flex items-center gap-2 text-sm text-neutral-700">
          <input type="checkbox" checked={form.publish} onChange={(e) => setForm({ ...form, publish: e.target.checked })} className="rounded border-neutral-300" />
          Publish immediately
        </label>

        <button type="submit" disabled={creating} className="h-10 rounded-xl bg-neutral-900 px-4 text-sm font-semibold text-white disabled:opacity-50">
          {creating ? "Creating…" : "Create event"}
        </button>
      </form>

      <section className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wide text-neutral-500">Your events</h2>
        {events.map((event) => {
          const actions: { status: RestaurantEventStatus; label: string }[] =
            event.status === "DRAFT" || event.status === "UNPUBLISHED"
              ? [{ status: "PUBLISHED", label: "Publish" }, { status: "CANCELLED", label: "Cancel" }]
              : event.status === "PUBLISHED"
                ? [{ status: "UNPUBLISHED", label: "Unpublish" }, { status: "COMPLETED", label: "Complete" }, { status: "CANCELLED", label: "Cancel" }]
                : [];
          return (
            <article key={event.id} className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-bold text-neutral-900">{event.title}</h3>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusStyle[event.status]}`}>{event.status}</span>
                    {event.category && <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-neutral-600">{event.category.replaceAll("_", " ")}</span>}
                  </div>
                  {(event.shortDescription || event.subtitle) && <p className="mt-1 text-sm text-neutral-500">{event.shortDescription || event.subtitle}</p>}
                  <p className="mt-2 text-sm text-neutral-600">{formatWhen(event.startsAt)}</p>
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
            </article>
          );
        })}
        {events.length === 0 && <p className="rounded-2xl border border-dashed border-neutral-300 p-10 text-center text-sm text-neutral-500">No events yet.</p>}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Ticket className="h-4 w-4 text-neutral-700" />
            <h2 className="text-sm font-bold uppercase tracking-wide text-neutral-500">Guest list / bookings</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search guests…" className="h-9 rounded-xl border border-neutral-300 bg-white pl-9 pr-3 text-sm" />
            </label>
            <button type="button" onClick={exportCsv} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-neutral-300 px-3 text-xs font-semibold text-neutral-700">
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>
        </div>

        {filteredBookings.map((booking) => {
          const actions =
            booking.status === "PENDING"
              ? (["CONFIRMED", "CANCELLED"] as const)
              : booking.status === "CONFIRMED"
                ? (["CHECKED_IN", "CANCELLED"] as const)
                : [];
          return (
            <article key={booking.id} className="rounded-2xl border border-neutral-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-bold text-neutral-900">{booking.customerName}</h3>
                  <p className="text-sm text-neutral-500">{booking.customerPhone}{booking.customerEmail ? ` · ${booking.customerEmail}` : ""}</p>
                  <p className="mt-1 text-sm text-neutral-600">{booking.eventTitleSnapshot} · {booking.tierOrPackageName} × {booking.quantity}</p>
                  <p className="mt-1 font-mono text-xs text-neutral-500">{booking.bookingReference}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-neutral-800">₹{booking.totalAmount.toFixed(0)}</p>
                  <p className="text-xs text-neutral-500">{booking.status.replace("_", " ")} · {booking.paymentStatus.replace("_", " ")}</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {actions.map((status) => (
                  <button key={status} type="button" disabled={busyId === booking.id} onClick={() => void changeBookingStatus(booking, status)} className="h-8 rounded-lg border border-neutral-300 px-3 text-xs font-semibold text-neutral-700 disabled:opacity-50">
                    {status === "CHECKED_IN" ? "Check in" : status === "CONFIRMED" ? "Confirm" : "Cancel"}
                  </button>
                ))}
                {booking.paymentStatus === "UNPAID" && booking.totalAmount > 0 && (
                  <button type="button" disabled={busyId === booking.id} onClick={() => void markPaidOffline(booking)} className="h-8 rounded-lg border border-emerald-200 px-3 text-xs font-semibold text-emerald-700 disabled:opacity-50">
                    Mark paid (offline)
                  </button>
                )}
              </div>
            </article>
          );
        })}
        {filteredBookings.length === 0 && (
          <p className="rounded-2xl border border-dashed border-neutral-300 p-8 text-center text-sm text-neutral-500">No bookings match.</p>
        )}
      </section>
    </div>
  );
}
