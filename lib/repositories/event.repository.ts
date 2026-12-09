import { randomUUID } from "node:crypto";
import type {
  EventBooking,
  EventBookingStatus,
  EventPaymentStatus,
  RestaurantEvent,
  RestaurantEventStatus,
} from "@/types";
import { EventBookingModel, RestaurantEventModel } from "@/lib/db/models";
import { connectToDatabase } from "@/lib/db/mongodb";
import { toDomain } from "@/lib/db/mongo-mappers";

const toEvent = (value: unknown) => toDomain<RestaurantEvent>(value);
const toBooking = (value: unknown) => toDomain<EventBooking>(value);

export class EventRepositoryError extends Error {
  constructor(message: string, readonly statusCode: number) {
    super(message);
  }
}

export class EventRepository {
  async findByRestaurant(restaurantId: string, status?: RestaurantEventStatus) {
    await connectToDatabase();
    const filter: { restaurantId: string; status?: RestaurantEventStatus } = { restaurantId };
    if (status) filter.status = status;
    const events = await RestaurantEventModel.find(filter).sort({ startsAt: 1, createdAt: -1 }).lean();
    return events.map(toEvent);
  }

  async findPublishedUpcoming(restaurantId: string) {
    await connectToDatabase();
    const now = new Date().toISOString();
    const events = await RestaurantEventModel.find({
      restaurantId,
      status: "PUBLISHED",
      startsAt: { $gte: now },
    })
      .sort({ startsAt: 1 })
      .lean();
    return events.map(toEvent);
  }

  async findByRestaurantAndId(restaurantId: string, id: string) {
    await connectToDatabase();
    const event = await RestaurantEventModel.findOne({ restaurantId, id }).lean();
    return event ? toEvent(event) : null;
  }

  async create(input: Omit<RestaurantEvent, "id" | "createdAt" | "updatedAt">) {
    await connectToDatabase();
    const now = new Date().toISOString();
    const [record] = await RestaurantEventModel.create([
      {
        ...input,
        id: `event-${randomUUID()}`,
        createdAt: now,
        updatedAt: now,
      },
    ]);
    return toEvent(record.toObject());
  }

  async update(restaurantId: string, id: string, patch: Partial<RestaurantEvent>) {
    await connectToDatabase();
    const updated = await RestaurantEventModel.findOneAndUpdate(
      { restaurantId, id },
      { $set: { ...patch, updatedAt: new Date().toISOString() } },
      { new: true },
    ).lean();
    return updated ? toEvent(updated) : null;
  }

  async listBookings(restaurantId: string, eventId?: string) {
    await connectToDatabase();
    const filter: { restaurantId: string; eventId?: string } = { restaurantId };
    if (eventId) filter.eventId = eventId;
    const bookings = await EventBookingModel.find(filter).sort({ createdAt: -1 }).lean();
    return bookings.map(toBooking);
  }

  async createBookingWithCapacity(input: {
    restaurantId: string;
    eventId: string;
    kind: EventBooking["kind"];
    tierOrPackageId: string;
    quantity: number;
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    guestCount?: number;
    bookingReference: string;
  }) {
    const connection = await connectToDatabase();
    const session = await connection.startSession();
    let created: EventBooking | null = null;

    try {
      await session.withTransaction(async () => {
        const event = await RestaurantEventModel.findOne({
          restaurantId: input.restaurantId,
          id: input.eventId,
          status: "PUBLISHED",
        })
          .session(session)
          .lean();
        if (!event) throw new EventRepositoryError("Event is not available for booking.", 404);

        const collectionKey = input.kind === "TICKET" ? "ticketTiers" : "tablePackages";
        const items = (event[collectionKey] ?? []) as Array<{
          id: string;
          name: string;
          price: number;
          capacity: number;
          soldCount: number;
          guestCount?: number;
        }>;
        const item = items.find((entry) => entry.id === input.tierOrPackageId);
        if (!item) throw new EventRepositoryError("Selected ticket or package was not found.", 404);
        if (item.soldCount + input.quantity > item.capacity) {
          throw new EventRepositoryError("Not enough capacity remaining for that selection.", 409);
        }

        const updated = await RestaurantEventModel.findOneAndUpdate(
          {
            restaurantId: input.restaurantId,
            id: input.eventId,
            status: "PUBLISHED",
            [`${collectionKey}.id`]: input.tierOrPackageId,
            [`${collectionKey}.soldCount`]: { $lte: item.capacity - input.quantity },
          },
          { $inc: { [`${collectionKey}.$.soldCount`]: input.quantity }, $set: { updatedAt: new Date().toISOString() } },
          { new: true, session },
        ).lean();
        if (!updated) throw new EventRepositoryError("Capacity just sold out. Please choose another option.", 409);

        const now = new Date().toISOString();
        const unitPrice = item.price;
        const free = unitPrice === 0;
        const [record] = await EventBookingModel.create(
          [
            {
              id: `event-booking-${randomUUID()}`,
              restaurantId: input.restaurantId,
              eventId: input.eventId,
              eventTitleSnapshot: event.title,
              bookingReference: input.bookingReference,
              kind: input.kind,
              tierOrPackageId: item.id,
              tierOrPackageName: item.name,
              quantity: input.quantity,
              unitPrice,
              totalAmount: unitPrice * input.quantity,
              customerName: input.customerName,
              customerPhone: input.customerPhone,
              customerEmail: input.customerEmail,
              guestCount: input.guestCount ?? (input.kind === "TABLE_PACKAGE" ? item.guestCount : input.quantity),
              status: free ? "CONFIRMED" : "PENDING",
              paymentStatus: free ? "NOT_REQUIRED" : "UNPAID",
              createdAt: now,
              updatedAt: now,
            },
          ],
          { session },
        );
        created = toBooking(record.toObject());
      });

      if (!created) throw new EventRepositoryError("Unable to complete the booking.", 500);
      return created;
    } finally {
      await session.endSession();
    }
  }

  async updateBookingStatus(
    restaurantId: string,
    id: string,
    currentStatus: EventBookingStatus,
    status: EventBookingStatus,
  ) {
    await connectToDatabase();
    const patch: Partial<EventBooking> = {
      status,
      updatedAt: new Date().toISOString(),
    };
    if (status === "CHECKED_IN") patch.checkInAt = new Date().toISOString();
    const updated = await EventBookingModel.findOneAndUpdate(
      { restaurantId, id, status: currentStatus },
      { $set: patch },
      { new: true },
    ).lean();
    return updated ? toBooking(updated) : null;
  }

  async updateBookingPayment(
    restaurantId: string,
    id: string,
    paymentStatus: EventPaymentStatus,
    paymentProviderRef?: string,
  ) {
    await connectToDatabase();
    const patch: Partial<EventBooking> = {
      paymentStatus,
      updatedAt: new Date().toISOString(),
    };
    if (paymentProviderRef) patch.paymentProviderRef = paymentProviderRef;
    if (paymentStatus === "PAID") {
      patch.status = "CONFIRMED";
    }
    const updated = await EventBookingModel.findOneAndUpdate(
      { restaurantId, id },
      { $set: patch },
      { new: true },
    ).lean();
    return updated ? toBooking(updated) : null;
  }
}

export const eventRepository = new EventRepository();
