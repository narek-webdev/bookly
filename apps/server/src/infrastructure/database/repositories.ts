import type {
  AdminBookingQueryDTO,
  AdminSlotQueryDTO,
  CreateServiceDTO,
  UpdateServiceDTO,
} from "@bookly/shared";
import { z } from "zod";
import { BookingConflictError, SchedulingConflictError } from "../../core/errors/AppError.js";
import type {
  BookingRecord,
  BookingSnapshot,
  IBookingRepository,
} from "../../modules/bookings/domain/IBookingRepository.js";
import { Prisma } from "../../generated/prisma/client.js";
import type { IServiceRepository } from "../../modules/services/domain/IServiceRepository.js";
import type {
  ISlotRepository,
  SlotInterval,
  SlotSnapshot,
} from "../../modules/slots/domain/ISlotRepository.js";

const serviceSelection = {
  id: true,
  name: true,
  description: true,
  durationMinutes: true,
  price: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ServiceSelect;

const intervalSelection = {
  id: true,
  startTime: true,
  endTime: true,
} satisfies Prisma.TimeSlotSelect;
const slotSelection = {
  ...intervalSelection,
  serviceId: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.TimeSlotSelect;

const bookingSelection = {
  id: true,
  userId: true,
  slotId: true,
  status: true,
  priceAtBooking: true,
} satisfies Prisma.BookingSelect;
const bookingRecordSelection = {
  ...bookingSelection,
  createdAt: true,
  updatedAt: true,
  cancelledAt: true,
  slot: {
    select: { startTime: true, endTime: true, service: { select: { id: true, name: true } } },
  },
  user: { select: { id: true, firstName: true, lastName: true, email: true } },
} satisfies Prisma.BookingSelect;

function bookingRecord({
  user,
  ...booking
}: Prisma.BookingGetPayload<{ select: typeof bookingRecordSelection }>) {
  return { ...booking, customer: user, priceAtBooking: booking.priceAtBooking.toFixed(2) };
}

const activeBookingErrorMeta = z.object({
  driverAdapterError: z.object({
    cause: z.object({ constraint: z.object({ index: z.literal("unique_active_booking") }) }),
  }),
});

const activeBooking = {
  status: { in: ["PENDING", "CONFIRMED"] },
} satisfies Prisma.BookingWhereInput;
const slotOrder: Prisma.TimeSlotOrderByWithRelationInput[] = [{ startTime: "asc" }, { id: "asc" }];

function serviceRecord(service: Prisma.ServiceGetPayload<{ select: typeof serviceSelection }>) {
  return { ...service, price: service.price.toFixed(2) };
}

export class PrismaServiceRepository implements IServiceRepository {
  constructor(private readonly database: Prisma.TransactionClient) {}

  async findActiveById(id: string) {
    const service = await this.database.service.findUnique({
      where: { id, isActive: true },
      select: serviceSelection,
    });
    return service && serviceRecord(service);
  }

  async list(activeOnly: boolean) {
    const services = await this.database.service.findMany({
      where: activeOnly ? { isActive: true } : {},
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: serviceSelection,
    });
    return services.map(serviceRecord);
  }

  async lockById(id: string) {
    const rows = await this.database.$queryRaw<{ id: string }[]>`
      SELECT id FROM services WHERE id = ${id}::uuid FOR UPDATE
    `;
    if (rows.length === 0) return null;
    const service = await this.database.service.findUnique({
      where: { id },
      select: serviceSelection,
    });
    return service && serviceRecord(service);
  }

  async create({ name, description, durationMinutes, price }: CreateServiceDTO) {
    return serviceRecord(
      await this.database.service.create({
        data: { name, description, durationMinutes, price },
        select: serviceSelection,
      }),
    );
  }

  async update(
    id: string,
    { name, description, durationMinutes, price, isActive }: UpdateServiceDTO,
  ) {
    return serviceRecord(
      await this.database.service.update({
        where: { id },
        data: { name, description, durationMinutes, price, isActive },
        select: serviceSelection,
      }),
    );
  }
}

const exclusionErrorMeta = z.object({
  driverAdapterError: z.object({ cause: z.object({ originalCode: z.literal("23P01") }) }),
});

function rethrowSlotWrite(error: unknown): never {
  // The time_slots table has one exclusion constraint, no_overlapping_slots.
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    exclusionErrorMeta.safeParse(error.meta).success
  ) {
    throw new SchedulingConflictError(
      "SLOT_OVERLAP",
      "An active slot for this service overlaps the requested interval.",
      { cause: error },
    );
  }
  throw error;
}

function available(now: Date): Prisma.TimeSlotWhereInput {
  return {
    isActive: true,
    startTime: { gt: now },
    service: { isActive: true },
    bookings: { none: activeBooking },
  };
}

export class PrismaSlotRepository implements ISlotRepository {
  constructor(private readonly database: Prisma.TransactionClient) {}

  findById(id: string) {
    return this.database.timeSlot.findUnique({ where: { id }, select: slotSelection });
  }

  async lockById(id: string) {
    const rows = await this.database.$queryRaw<{ id: string }[]>`
      SELECT id FROM time_slots WHERE id = ${id}::uuid FOR UPDATE
    `;
    return rows.length > 0 ? this.findById(id) : null;
  }

  async create({ serviceId, startTime, endTime, isActive }: Omit<SlotSnapshot, "id">) {
    try {
      return await this.database.timeSlot.create({
        data: { serviceId, startTime, endTime, isActive },
        select: slotSelection,
      });
    } catch (error) {
      rethrowSlotWrite(error);
    }
  }

  async update(
    id: string,
    { startTime, endTime, isActive }: Partial<SlotInterval & { isActive: boolean }>,
  ) {
    try {
      return await this.database.timeSlot.update({
        where: { id },
        data: { startTime, endTime, isActive },
        select: slotSelection,
      });
    } catch (error) {
      rethrowSlotWrite(error);
    }
  }

  listAvailable(serviceId: string, from: Date, to: Date, now: Date) {
    return this.database.timeSlot.findMany({
      where: { serviceId, startTime: { gte: from, lt: to }, AND: available(now) },
      orderBy: slotOrder,
      select: intervalSelection,
    });
  }

  async listAdmin(query: AdminSlotQueryDTO, now: Date) {
    const { serviceId, isActive, isAvailable, from, to, page, pageSize } = query;
    const rows = await this.database.timeSlot.findMany({
      where: {
        serviceId,
        isActive,
        ...(from && to && { startTime: { gte: new Date(from), lt: new Date(to) } }),
        ...(isAvailable === true && { AND: available(now) }),
        ...(isAvailable === false && { NOT: available(now) }),
      },
      orderBy: slotOrder,
      skip: (page - 1) * pageSize,
      take: pageSize + 1,
      select: {
        ...slotSelection,
        service: { select: { name: true, isActive: true } },
        _count: { select: { bookings: true } },
        bookings: { where: activeBooking, select: { id: true }, take: 1 },
      },
    });
    return rows.map(({ service, bookings, _count, ...slot }) => ({
      ...slot,
      serviceName: service.name,
      serviceIsActive: service.isActive,
      hasActiveBooking: bookings.length > 0,
      hasBookingHistory: _count.bookings > 0,
    }));
  }
}

export class PrismaBookingRepository implements IBookingRepository {
  constructor(private readonly database: Prisma.TransactionClient) {}

  async hasHistoryForSlot(slotId: string) {
    return (
      (await this.database.booking.findFirst({
        where: { slotId },
        select: { id: true },
      })) !== null
    );
  }

  async findActiveBySlot(slotId: string): Promise<BookingSnapshot | null> {
    const booking = await this.database.booking.findFirst({
      where: { slotId, ...activeBooking },
      select: bookingSelection,
    });
    return booking && { ...booking, priceAtBooking: booking.priceAtBooking.toFixed(2) };
  }

  async findById(id: string, userId?: string) {
    const booking = await this.database.booking.findUnique({
      where: { id, userId },
      select: bookingRecordSelection,
    });
    return booking && bookingRecord(booking);
  }

  async findReference(id: string, userId?: string) {
    const booking = await this.database.booking.findUnique({
      where: { id, userId },
      select: { slotId: true, slot: { select: { serviceId: true } } },
    });
    return booking && { slotId: booking.slotId, serviceId: booking.slot.serviceId };
  }

  async list({ page, limit, status, serviceId, from, to }: AdminBookingQueryDTO, userId?: string) {
    const rows = await this.database.booking.findMany({
      where: {
        userId,
        status,
        slot: {
          serviceId,
          ...(from && to && { startTime: { gte: new Date(from), lt: new Date(to) } }),
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * limit,
      take: limit + 1,
      select: bookingRecordSelection,
    });
    return rows.map(bookingRecord);
  }

  async createPending({
    userId,
    slotId,
    priceAtBooking,
  }: Pick<BookingSnapshot, "userId" | "slotId" | "priceAtBooking">) {
    try {
      return bookingRecord(
        await this.database.booking.create({
          data: { userId, slotId, priceAtBooking, status: "PENDING" },
          select: bookingRecordSelection,
        }),
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002" &&
        activeBookingErrorMeta.safeParse(error.meta).success
      ) {
        throw new BookingConflictError(
          "SLOT_ALREADY_BOOKED",
          "The slot already has an active booking.",
          { cause: error },
        );
      }
      throw error;
    }
  }

  async lockById(id: string) {
    const rows = await this.database.$queryRaw<{ id: string }[]>`
      SELECT id FROM bookings WHERE id = ${id}::uuid FOR UPDATE
    `;
    return rows.length > 0 ? this.findById(id) : null;
  }

  async saveStatus(
    id: string,
    { status, cancelledAt }: Pick<BookingRecord, "status" | "cancelledAt">,
  ) {
    return bookingRecord(
      await this.database.booking.update({
        where: { id },
        data: { status, cancelledAt },
        select: bookingRecordSelection,
      }),
    );
  }
}
