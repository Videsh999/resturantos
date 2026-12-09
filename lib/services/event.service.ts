import { randomBytes, randomUUID } from "node:crypto";
import type {
  EventBooking,
  EventBookingStatus,
  EventEntryType,
  EventModuleStats,
  EventPaymentStatus,
  EventTablePackage,
  EventTicketTier,
  RestaurantEvent,
  RestaurantEventStatus,
} from "@/types";
import { eventRepository, EventRepositoryError } from "@/lib/repositories/event.repository";
import type { CreateEventBookingInput, CreateRestaurantEventInput, UpdateRestaurantEventInput } from "@/lib/validations";

const eventStatusTransitions: Record<RestaurantEventStatus, RestaurantEventStatus[]> = {
  DRAFT: ["PUBLISHED", "CANCELLED"],
  PUBLISHED: ["UNPUBLISHED", "CANCELLED", "COMPLETED"],
  UNPUBLISHED: ["PUBLISHED", "CANCELLED"],
  CANCELLED: [],
  // Allow revive after date edits — restaurants aren't stuck with a completed past event.
  COMPLETED: ["PUBLISHED", "UNPUBLISHED"],
};

export function canTransitionEventStatus(from: RestaurantEventStatus, to: RestaurantEventStatus) {
  return eventStatusTransitions[from].includes(to);
}

const bookingStatusTransitions: Record<EventBookingStatus, EventBookingStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["CHECKED_IN", "CANCELLED"],
  CHECKED_IN: [],
  CANCELLED: [],
};

export class EventServiceError extends Error {
  constructor(message: string, readonly statusCode = 400) {
    super(message);
  }
}

function deriveEntryType(tiers: EventTicketTier[], packages: EventTablePackage[]): EventEntryType {
  const prices = [...tiers, ...packages].map((item) => item.price);
  if (!prices.length) return "FREE";
  const hasFree = prices.some((price) => price === 0);
  const hasPaid = prices.some((price) => price > 0);
  if (hasFree && hasPaid) return "MIXED";
  if (hasPaid) return "PAID";
  return "FREE";
}

function makeBookingReference() {
  return `EVT-${randomBytes(3).toString("hex").toUpperCase()}`;
}

function normalizeTiers(tiers: CreateRestaurantEventInput["ticketTiers"] = []): EventTicketTier[] {
  return tiers.map((tier) => ({
    id: tier.id?.trim() || `tier-${randomUUID()}`,
    name: tier.name.trim(),
    price: tier.price,
    capacity: tier.capacity,
    soldCount: 0,
    description: tier.description?.trim() || undefined,
    bookingOpensAt: tier.bookingOpensAt || undefined,
    bookingClosesAt: tier.bookingClosesAt || undefined,
    maxPerBooking: tier.maxPerBooking,
  }));
}

function normalizePackages(packages: CreateRestaurantEventInput["tablePackages"] = []): EventTablePackage[] {
  return packages.map((pkg) => ({
    id: pkg.id?.trim() || `package-${randomUUID()}`,
    name: pkg.name.trim(),
    price: pkg.price,
    capacity: pkg.capacity,
    soldCount: 0,
    guestCount: pkg.guestCount,
    includes: pkg.includes?.trim() || undefined,
    description: pkg.description?.trim() || undefined,
    tableId: pkg.tableId?.trim() || undefined,
    bookingOpensAt: pkg.bookingOpensAt || undefined,
    bookingClosesAt: pkg.bookingClosesAt || undefined,
    maxPerBooking: pkg.maxPerBooking,
  }));
}

function assertBookingWindow(event: RestaurantEvent, item: { bookingOpensAt?: string; bookingClosesAt?: string }) {
  const now = Date.now();
  const opensAt = item.bookingOpensAt ?? event.bookingOpensAt;
  const closesAt = item.bookingClosesAt ?? event.bookingClosesAt;
  if (opensAt && now < new Date(opensAt).getTime()) {
    throw new EventServiceError("Booking for this option has not opened yet.", 409);
  }
  if (closesAt && now > new Date(closesAt).getTime()) {
    throw new EventServiceError("Booking for this option has closed.", 409);
  }
}

export class EventService {
  async list(restaurantId: string, status?: RestaurantEventStatus) {
    await this.completePastPublished(restaurantId);
    return eventRepository.findByRestaurant(restaurantId, status);
  }

  async listPublishedUpcoming(restaurantId: string) {
    await this.completePastPublished(restaurantId);
    return eventRepository.findPublishedUpcoming(restaurantId);
  }

  async get(restaurantId: string, id: string) {
    return eventRepository.findByRestaurantAndId(restaurantId, id);
  }

  async completePastPublished(restaurantId: string) {
    const now = new Date().toISOString();
    const events = await eventRepository.findByRestaurant(restaurantId, "PUBLISHED");
    await Promise.all(
      events
        .filter((event) => {
          const end = event.endsAt ?? event.startsAt;
          return end < now;
        })
        .map((event) => eventRepository.update(restaurantId, event.id, { status: "COMPLETED" })),
    );
  }

  async stats(restaurantId: string): Promise<EventModuleStats> {
    const [events, bookings] = await Promise.all([
      this.list(restaurantId),
      eventRepository.listBookings(restaurantId),
    ]);
    const now = new Date().toISOString();
    const activeBookings = bookings.filter((booking) => booking.status !== "CANCELLED");
    const revenueBookings = activeBookings.filter(
      (booking) =>
        booking.paymentStatus === "PAID" ||
        booking.paymentStatus === "NOT_REQUIRED" ||
        (booking.totalAmount === 0 && booking.status !== "CANCELLED"),
    );

    return {
      totalEvents: events.length,
      upcomingEvents: events.filter((event) => event.status === "PUBLISHED" && event.startsAt >= now).length,
      publishedEvents: events.filter((event) => event.status === "PUBLISHED").length,
      totalBookings: activeBookings.length,
      ticketsSold: activeBookings.reduce((sum, booking) => sum + booking.quantity, 0),
      eventRevenue: revenueBookings.reduce((sum, booking) => sum + booking.totalAmount, 0),
    };
  }

  async create(restaurantId: string, input: CreateRestaurantEventInput): Promise<RestaurantEvent> {
    const ticketTiers = normalizeTiers(input.ticketTiers);
    const tablePackages = normalizePackages(input.tablePackages);
    if (!ticketTiers.length && !tablePackages.length) {
      throw new EventServiceError("Add at least one ticket tier or table package.");
    }
    const startsAt = new Date(input.startsAt).toISOString();
    const endsAt = input.endsAt ? new Date(input.endsAt).toISOString() : undefined;
    if (endsAt && endsAt <= startsAt) {
      throw new EventServiceError("Event end time must be after the start time.");
    }

    return eventRepository.create({
      restaurantId,
      title: input.title.trim(),
      shortDescription: input.shortDescription?.trim() || undefined,
      subtitle: input.subtitle?.trim() || undefined,
      description: input.description?.trim() || undefined,
      category: input.category,
      posterUrl: input.posterUrl?.trim() || undefined,
      videoUrl: input.videoUrl?.trim() || undefined,
      mediaUrls: input.mediaUrls?.filter(Boolean),
      startsAt,
      endsAt,
      venueLabel: input.venueLabel?.trim() || undefined,
      highlights: input.highlights?.map((item) => item.trim()).filter(Boolean),
      termsAndConditions: input.termsAndConditions?.trim() || undefined,
      contactPhone: input.contactPhone?.trim() || undefined,
      contactEmail: input.contactEmail?.trim().toLowerCase() || undefined,
      status: input.publish ? "PUBLISHED" : "DRAFT",
      entryType: deriveEntryType(ticketTiers, tablePackages),
      ticketTiers,
      tablePackages,
      tags: input.tags?.map((tag) => tag.trim()).filter(Boolean),
      maxPerBooking: input.maxPerBooking,
      bookingOpensAt: input.bookingOpensAt ? new Date(input.bookingOpensAt).toISOString() : undefined,
      bookingClosesAt: input.bookingClosesAt ? new Date(input.bookingClosesAt).toISOString() : undefined,
      publishedAt: input.publish ? new Date().toISOString() : undefined,
    });
  }

  async update(restaurantId: string, id: string, input: UpdateRestaurantEventInput) {
    const current = await eventRepository.findByRestaurantAndId(restaurantId, id);
    if (!current) return null;

    const ticketTiers = input.ticketTiers
      ? input.ticketTiers.map((tier) => {
          const existing = current.ticketTiers.find((item) => item.id === tier.id);
          return {
            id: tier.id?.trim() || existing?.id || `tier-${randomUUID()}`,
            name: tier.name.trim(),
            price: tier.price,
            capacity: tier.capacity,
            soldCount: existing?.soldCount ?? 0,
            description: tier.description?.trim() || undefined,
            bookingOpensAt: tier.bookingOpensAt || existing?.bookingOpensAt,
            bookingClosesAt: tier.bookingClosesAt || existing?.bookingClosesAt,
            maxPerBooking: tier.maxPerBooking ?? existing?.maxPerBooking,
          };
        })
      : current.ticketTiers;

    const tablePackages = input.tablePackages
      ? input.tablePackages.map((pkg) => {
          const existing = current.tablePackages.find((item) => item.id === pkg.id);
          return {
            id: pkg.id?.trim() || existing?.id || `package-${randomUUID()}`,
            name: pkg.name.trim(),
            price: pkg.price,
            capacity: pkg.capacity,
            soldCount: existing?.soldCount ?? 0,
            guestCount: pkg.guestCount,
            includes: pkg.includes?.trim() || undefined,
            description: pkg.description?.trim() || undefined,
            tableId: pkg.tableId?.trim() || existing?.tableId,
            bookingOpensAt: pkg.bookingOpensAt || existing?.bookingOpensAt,
            bookingClosesAt: pkg.bookingClosesAt || existing?.bookingClosesAt,
            maxPerBooking: pkg.maxPerBooking ?? existing?.maxPerBooking,
          };
        })
      : current.tablePackages;

    if (!ticketTiers.length && !tablePackages.length) {
      throw new EventServiceError("Add at least one ticket tier or table package.");
    }

    const startsAt = input.startsAt ? new Date(input.startsAt).toISOString() : current.startsAt;
    const endsAt = input.endsAt === null
      ? undefined
      : input.endsAt
        ? new Date(input.endsAt).toISOString()
        : current.endsAt;
    if (endsAt && endsAt <= startsAt) {
      throw new EventServiceError("Event end time must be after the start time.");
    }

    const now = new Date().toISOString();
    const eventEnd = endsAt ?? startsAt;
    let status = current.status;
    let publishedAt = current.publishedAt;
    if (input.publish === true) {
      if (eventEnd < now) {
        throw new EventServiceError("Set a future start/end time before publishing this event.", 409);
      }
      status = "PUBLISHED";
      publishedAt = current.publishedAt ?? now;
    } else if (input.publish === false && (current.status === "PUBLISHED" || current.status === "COMPLETED")) {
      status = "UNPUBLISHED";
    }

    return eventRepository.update(restaurantId, id, {
      title: input.title?.trim() ?? current.title,
      shortDescription: input.shortDescription === undefined ? current.shortDescription : input.shortDescription?.trim() || undefined,
      subtitle: input.subtitle === undefined ? current.subtitle : input.subtitle?.trim() || undefined,
      description: input.description === undefined ? current.description : input.description?.trim() || undefined,
      category: input.category ?? current.category,
      posterUrl: input.posterUrl === undefined ? current.posterUrl : input.posterUrl?.trim() || undefined,
      videoUrl: input.videoUrl === undefined ? current.videoUrl : input.videoUrl?.trim() || undefined,
      mediaUrls: input.mediaUrls ?? current.mediaUrls,
      startsAt,
      endsAt,
      venueLabel: input.venueLabel === undefined ? current.venueLabel : input.venueLabel?.trim() || undefined,
      highlights: input.highlights ?? current.highlights,
      termsAndConditions: input.termsAndConditions === undefined ? current.termsAndConditions : input.termsAndConditions?.trim() || undefined,
      contactPhone: input.contactPhone === undefined ? current.contactPhone : input.contactPhone?.trim() || undefined,
      contactEmail: input.contactEmail === undefined ? current.contactEmail : input.contactEmail?.trim().toLowerCase() || undefined,
      status,
      publishedAt,
      entryType: deriveEntryType(ticketTiers, tablePackages),
      ticketTiers,
      tablePackages,
      tags: input.tags ?? current.tags,
      maxPerBooking: input.maxPerBooking ?? current.maxPerBooking,
      bookingOpensAt: input.bookingOpensAt === undefined
        ? current.bookingOpensAt
        : input.bookingOpensAt
          ? new Date(input.bookingOpensAt).toISOString()
          : undefined,
      bookingClosesAt: input.bookingClosesAt === undefined
        ? current.bookingClosesAt
        : input.bookingClosesAt
          ? new Date(input.bookingClosesAt).toISOString()
          : undefined,
    });
  }

  async updateStatus(restaurantId: string, id: string, status: RestaurantEventStatus) {
    const current = await eventRepository.findByRestaurantAndId(restaurantId, id);
    if (!current) return null;
    if (!eventStatusTransitions[current.status].includes(status)) {
      throw new EventServiceError(`Event cannot move from ${current.status} to ${status}.`, 409);
    }
    if (status === "PUBLISHED") {
      const end = current.endsAt ?? current.startsAt;
      if (end < new Date().toISOString()) {
        throw new EventServiceError("Update the event dates to the future before publishing again.", 409);
      }
    }
    return eventRepository.update(restaurantId, id, {
      status,
      publishedAt: status === "PUBLISHED" ? current.publishedAt ?? new Date().toISOString() : current.publishedAt,
    });
  }

  async listBookings(restaurantId: string, eventId?: string) {
    return eventRepository.listBookings(restaurantId, eventId);
  }

  async createBooking(restaurantId: string, input: CreateEventBookingInput) {
    const event = await eventRepository.findByRestaurantAndId(restaurantId, input.eventId);
    if (!event || event.status !== "PUBLISHED") {
      throw new EventServiceError("Event is not available for booking.", 404);
    }

    const items = input.kind === "TICKET" ? event.ticketTiers : event.tablePackages;
    const item = items.find((entry) => entry.id === input.tierOrPackageId);
    if (!item) throw new EventServiceError("Selected ticket or package was not found.", 404);
    assertBookingWindow(event, item);

    const maxPerBooking = item.maxPerBooking ?? event.maxPerBooking ?? 10;
    if (input.quantity > maxPerBooking) {
      throw new EventServiceError(`You can book at most ${maxPerBooking} for this option.`, 400);
    }

    try {
      const booking = await eventRepository.createBookingWithCapacity({
        restaurantId,
        eventId: input.eventId,
        kind: input.kind,
        tierOrPackageId: input.tierOrPackageId,
        quantity: input.quantity,
        customerName: input.customerName.trim(),
        customerPhone: input.customerPhone.replace(/\s+/g, " ").trim(),
        customerEmail: input.customerEmail?.trim().toLowerCase() || undefined,
        guestCount: input.guestCount,
        bookingReference: makeBookingReference(),
      });
      return booking;
    } catch (error) {
      if (error instanceof EventRepositoryError) {
        throw new EventServiceError(error.message, error.statusCode);
      }
      throw error;
    }
  }

  async updateBookingStatus(restaurantId: string, id: string, status: EventBookingStatus) {
    const bookings = await eventRepository.listBookings(restaurantId);
    const current = bookings.find((booking) => booking.id === id);
    if (!current) return null;
    if (!bookingStatusTransitions[current.status].includes(status)) {
      throw new EventServiceError(`Booking cannot move from ${current.status} to ${status}.`, 409);
    }
    const updated = await eventRepository.updateBookingStatus(restaurantId, id, current.status, status);
    if (!updated) throw new EventServiceError("Booking status changed. Refresh and try again.", 409);
    return updated;
  }

  /**
   * Mark payment confirmed only after a real payment provider webhook / capture.
   * Admins may mark UNPAID → PAID only when collecting offline (cash/UPI at door) — audit via updatedAt.
   */
  async updateBookingPaymentStatus(restaurantId: string, id: string, paymentStatus: EventPaymentStatus, paymentProviderRef?: string) {
    const bookings = await eventRepository.listBookings(restaurantId);
    const current = bookings.find((booking) => booking.id === id);
    if (!current) return null;
    if (current.paymentStatus === "NOT_REQUIRED" && paymentStatus !== "NOT_REQUIRED") {
      throw new EventServiceError("This booking does not require payment.");
    }
    return eventRepository.updateBookingPayment(restaurantId, id, paymentStatus, paymentProviderRef);
  }

  lowestEntryPrice(event: RestaurantEvent): number | null {
    const prices = [...event.ticketTiers, ...event.tablePackages].map((item) => item.price);
    if (!prices.length) return null;
    return Math.min(...prices);
  }

  toPublicEvent(event: RestaurantEvent) {
    return {
      id: event.id,
      title: event.title,
      shortDescription: event.shortDescription,
      subtitle: event.subtitle,
      description: event.description,
      category: event.category,
      posterUrl: event.posterUrl,
      videoUrl: event.videoUrl,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      venueLabel: event.venueLabel,
      highlights: event.highlights,
      termsAndConditions: event.termsAndConditions,
      contactPhone: event.contactPhone,
      contactEmail: event.contactEmail,
      entryType: event.entryType,
      ticketTiers: event.ticketTiers.map(({ id, name, price, capacity, soldCount, description, maxPerBooking }) => ({
        id, name, price, capacity, soldCount, description, maxPerBooking,
        remaining: Math.max(0, capacity - soldCount),
      })),
      tablePackages: event.tablePackages.map(({ id, name, price, capacity, soldCount, guestCount, includes, description, maxPerBooking }) => ({
        id, name, price, capacity, soldCount, guestCount, includes, description, maxPerBooking,
        remaining: Math.max(0, capacity - soldCount),
      })),
      fromPrice: this.lowestEntryPrice(event),
      remainingTickets: event.ticketTiers.reduce((sum, tier) => sum + Math.max(0, tier.capacity - tier.soldCount), 0),
      remainingPackages: event.tablePackages.reduce((sum, pkg) => sum + Math.max(0, pkg.capacity - pkg.soldCount), 0),
    };
  }

  toPublicBooking(booking: EventBooking) {
    return {
      id: booking.id,
      bookingReference: booking.bookingReference,
      eventTitleSnapshot: booking.eventTitleSnapshot,
      kind: booking.kind,
      tierOrPackageName: booking.tierOrPackageName,
      quantity: booking.quantity,
      totalAmount: booking.totalAmount,
      status: booking.status,
      paymentStatus: booking.paymentStatus,
      createdAt: booking.createdAt,
    };
  }
}

export const eventService = new EventService();
