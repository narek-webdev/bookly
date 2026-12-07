import {
  adminBookingQuerySchema,
  BookingStatus,
  bookingQuerySchema,
  createBookingSchema,
  updateBookingStatusSchema,
  UserRole,
} from "@bookly/shared";
import { describe, expect, it, vi } from "vitest";
import type { ITransactionContext, IUnitOfWork } from "../src/core/interfaces/IUnitOfWork.js";
import { Prisma } from "../src/generated/prisma/client.js";
import { PrismaBookingRepository } from "../src/infrastructure/database/repositories.js";
import { BookingService } from "../src/modules/bookings/application/BookingService.js";
import {
  Booking,
  BookingTimeRestrictionError,
  InvalidBookingTransitionError,
} from "../src/modules/bookings/domain/Booking.js";
import type { BookingRecord } from "../src/modules/bookings/domain/IBookingRepository.js";
import { DashboardService } from "../src/modules/dashboard/application/DashboardService.js";

const slotId = "bcec786c-a200-4549-8529-baa83df83154";
const serviceId = "bcec786c-a200-4549-8529-baa83df83155";
const customer = { id: "customer", role: UserRole.CUSTOMER };
const admin = { id: "admin", role: UserRole.ADMIN };
const now = new Date("2030-01-01T06:00:00Z");
const start = new Date("2030-01-01T07:00:00Z");
const end = new Date("2030-01-01T08:00:00Z");
const cancellation = new Date("2030-01-01T05:00:00Z");

function domain(status: BookingStatus) {
  return new Booking("booking", customer.id, "1234.56", {
    status,
    cancelledAt: status === "CANCELLED" ? cancellation : null,
    startTime: start,
    endTime: end,
  });
}

describe("Booking state machine", () => {
  it.each(Object.values(BookingStatus))("enforces every transition from %s", (status) => {
    const actions = [
      {
        method: (booking: Booking) => booking.confirm(now),
        target: "CONFIRMED",
        allowed: ["PENDING"],
      },
      {
        method: (booking: Booking) => booking.cancel(now, customer.role),
        target: "CANCELLED",
        allowed: ["PENDING", "CONFIRMED"],
      },
      {
        method: (booking: Booking) => booking.complete(end),
        target: "COMPLETED",
        allowed: ["CONFIRMED"],
      },
    ];
    for (const { method, target, allowed } of actions) {
      const booking = domain(status);
      if (allowed.includes(status)) {
        method(booking);
        expect(booking.getStatus()).toBe(target);
        expect(booking.getCancelledAt()).toEqual(target === "CANCELLED" ? now : null);
      } else {
        expect(() => method(booking)).toThrow(InvalidBookingTransitionError);
        expect(booking.getStatus()).toBe(status);
        expect(booking.getCancelledAt()).toEqual(status === "CANCELLED" ? cancellation : null);
      }
    }
  });

  it.each([start, end])("rejects confirmation and customer cancellation at %s", (time) => {
    const pending = domain("PENDING");
    const confirmed = domain("CONFIRMED");
    expect(() => pending.confirm(time)).toThrow(BookingTimeRestrictionError);
    expect(() => pending.cancel(time, customer.role)).toThrow(BookingTimeRestrictionError);
    expect(() => confirmed.cancel(time, customer.role)).toThrow(BookingTimeRestrictionError);
    expect(pending.getStatus()).toBe("PENDING");
    expect(confirmed.getStatus()).toBe("CONFIRMED");
    expect(pending.getCancelledAt()).toBeNull();
    expect(confirmed.getCancelledAt()).toBeNull();
  });

  it.each(["PENDING", "CONFIRMED"] as const)(
    "lets administrators cancel expired %s bookings",
    (status) => {
      const booking = domain(status);
      booking.cancel(end, admin.role);
      expect(booking.getStatus()).toBe("CANCELLED");
      expect(booking.getCancelledAt()).toEqual(end);
    },
  );

  it("allows completion at and after the end, leaving early attempts unmodified", () => {
    const booking = domain("CONFIRMED");
    expect(() => booking.complete(new Date(end.getTime() - 1))).toThrow(
      BookingTimeRestrictionError,
    );
    expect(booking.getStatus()).toBe("CONFIRMED");
    expect(booking.getCancelledAt()).toBeNull();
    booking.complete(end);
    expect(booking.getStatus()).toBe("COMPLETED");
    const later = domain("CONFIRMED");
    later.complete(new Date(end.getTime() + 1));
    expect(later.getStatus()).toBe("COMPLETED");
  });

  it("encapsulates its timestamps and rejects an inconsistent cancellation record", () => {
    const timestamp = new Date(now);
    const booking = domain("PENDING");
    booking.cancel(timestamp, customer.role);
    timestamp.setTime(0);
    booking.getCancelledAt()?.setTime(0);
    expect(booking.getCancelledAt()).toEqual(now);
    expect([booking.id, booking.userId, booking.priceAtBooking]).toEqual([
      "booking",
      customer.id,
      "1234.56",
    ]);
    expect(
      () =>
        new Booking("booking", customer.id, "1", {
          status: "PENDING",
          cancelledAt: cancellation,
          startTime: start,
          endTime: end,
        }),
    ).toThrow("Inconsistent persisted booking cancellation state.");
    const legacy = new Booking("legacy", customer.id, "1", {
      status: "CANCELLED",
      cancelledAt: null,
      startTime: start,
      endTime: end,
    });
    expect(() => legacy.cancel(now, admin.role)).toThrow(InvalidBookingTransitionError);
    expect(legacy.getCancelledAt()).toBeNull();
  });
});

describe("shared booking schemas", () => {
  it("accepts only a slot UUID for creation", () => {
    expect(createBookingSchema.parse({ slotId })).toEqual({ slotId });
    expect(createBookingSchema.safeParse({ slotId: "bad" }).success).toBe(false);
  });

  it.each([
    "userId",
    "price",
    "priceAtBooking",
    "status",
    "role",
    "serviceId",
    "createdAt",
    "startTime",
    "other",
  ])("rejects client-supplied %s", (field) => {
    expect(createBookingSchema.safeParse({ slotId, [field]: "value" }).success).toBe(false);
  });

  it.each(["CONFIRMED", "CANCELLED", "COMPLETED"])("accepts transition target %s", (status) => {
    expect(updateBookingStatusSchema.parse({ status })).toEqual({ status });
  });

  it.each([{ status: "PENDING" }, { status: "UNKNOWN" }, { status: "CONFIRMED", role: "ADMIN" }])(
    "rejects invalid transition payload %j",
    (input) => {
      expect(updateBookingStatusSchema.safeParse(input).success).toBe(false);
    },
  );

  it("defaults and bounds list pagination", () => {
    expect(bookingQuerySchema.parse({})).toEqual({ page: 1, limit: 10 });
    expect(bookingQuerySchema.parse({ page: "2", limit: "100", status: "PENDING" })).toEqual({
      page: 2,
      limit: 100,
      status: "PENDING",
    });
  });

  it.each([
    { page: "0" },
    { page: "-1" },
    { page: "1.1" },
    { page: "10001" },
    { limit: ["1", "2"] },
    { limit: "101" },
    { status: "UNKNOWN" },
    { userId: "anything" },
  ])("rejects invalid customer query %j", (input) => {
    expect(bookingQuerySchema.safeParse(input).success).toBe(false);
  });

  it("allows a 31-day appointment range with explicit offsets", () => {
    expect(
      adminBookingQuerySchema.safeParse({
        serviceId,
        from: "2030-01-01T10:00:00+04:00",
        to: "2030-02-01T06:00:00Z",
      }).success,
    ).toBe(true);
  });

  it.each([
    { from: now.toISOString() },
    { from: now.toISOString(), to: now.toISOString() },
    { from: start.toISOString(), to: now.toISOString() },
    { from: now.toISOString(), to: "2030-02-02T06:00:00Z" },
    { from: "2030-01-01T06:00:00", to: end.toISOString() },
    { serviceId: "bad" },
    { userId: "anything" },
  ])("rejects invalid administrator query %j", (input) => {
    expect(adminBookingQuerySchema.safeParse(input).success).toBe(false);
  });
});

const service = {
  id: serviceId,
  name: "Test service",
  description: "Test",
  price: "1234.56",
  durationMinutes: 60,
  isActive: true,
  createdAt: now,
  updatedAt: now,
};
const slot = {
  id: slotId,
  serviceId,
  startTime: start,
  endTime: end,
  isActive: true,
  createdAt: now,
  updatedAt: now,
};
const record: BookingRecord = {
  id: "booking",
  userId: customer.id,
  slotId,
  status: "PENDING",
  priceAtBooking: service.price,
  cancelledAt: null,
  createdAt: now,
  updatedAt: now,
  slot: { startTime: start, endTime: end, service: { id: service.id, name: service.name } },
  customer: {
    id: customer.id,
    firstName: "Customer",
    lastName: "Test",
    email: "customer@example.test",
  },
};

function fixture(time = now) {
  const context = {
    services: {
      findActiveById: vi.fn(),
      list: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      lockById: vi.fn<ITransactionContext["services"]["lockById"]>().mockResolvedValue(service),
    },
    slots: {
      create: vi.fn(),
      update: vi.fn(),
      listAvailable: vi.fn(),
      listAdmin: vi.fn(),
      findById: vi.fn<ITransactionContext["slots"]["findById"]>().mockResolvedValue(slot),
      lockById: vi.fn<ITransactionContext["slots"]["lockById"]>().mockResolvedValue(slot),
    },
    bookings: {
      hasHistoryForSlot: vi.fn(),
      findActiveBySlot: vi
        .fn<ITransactionContext["bookings"]["findActiveBySlot"]>()
        .mockResolvedValue(null),
      createPending: vi
        .fn<ITransactionContext["bookings"]["createPending"]>()
        .mockResolvedValue(record),
      findById: vi.fn(),
      list: vi.fn(),
      findReference: vi
        .fn<ITransactionContext["bookings"]["findReference"]>()
        .mockResolvedValue({ serviceId, slotId }),
      lockById: vi.fn<ITransactionContext["bookings"]["lockById"]>().mockResolvedValue(record),
      saveStatus: vi
        .fn<ITransactionContext["bookings"]["saveStatus"]>()
        .mockImplementation(async (_id, state) => ({ ...record, ...state })),
    },
  } satisfies ITransactionContext;
  const execute = vi.fn();
  const unit: IUnitOfWork = {
    execute(operation) {
      execute();
      return operation(context);
    },
  };
  const reads = {
    findById: vi.fn<ITransactionContext["bookings"]["findById"]>().mockResolvedValue(record),
    list: vi.fn<ITransactionContext["bookings"]["list"]>().mockResolvedValue([record, record]),
  };
  return {
    context,
    reads,
    execute,
    bookings: new BookingService(reads, unit, { now: () => time }),
  };
}

describe("BookingService", () => {
  it("creates under the service and slot locks with the authenticated owner and exact price", async () => {
    const { context, execute, reads, bookings } = fixture();
    expect(await bookings.create(customer, { slotId })).toEqual({
      id: record.id,
      status: "PENDING",
      priceAtBooking: "1234.56",
      service: { id: serviceId, name: service.name },
      slot: { id: slotId, startTime: start.toISOString(), endTime: end.toISOString() },
      cancelledAt: null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });
    expect(execute).toHaveBeenCalledOnce();
    expect(context.slots.findById).toHaveBeenCalledBefore(context.services.lockById);
    expect(context.services.lockById).toHaveBeenCalledBefore(context.slots.lockById);
    expect(context.slots.lockById).toHaveBeenCalledBefore(context.bookings.findActiveBySlot);
    expect(context.bookings.findActiveBySlot).toHaveBeenCalledBefore(
      context.bookings.createPending,
    );
    expect(context.bookings.createPending).toHaveBeenCalledWith({
      userId: customer.id,
      slotId,
      priceAtBooking: service.price,
    });
    expect(reads.findById).not.toHaveBeenCalled();
  });

  it.each([
    {
      problem: "missing slot",
      code: "RESOURCE_NOT_FOUND",
      arrange: ({ slots }: ReturnType<typeof fixture>["context"]) =>
        slots.findById.mockResolvedValue(null),
    },
    {
      problem: "disappearing slot",
      code: "RESOURCE_NOT_FOUND",
      arrange: ({ slots }: ReturnType<typeof fixture>["context"]) =>
        slots.lockById.mockResolvedValue(null),
    },
    {
      problem: "missing service",
      code: "RESOURCE_NOT_FOUND",
      arrange: ({ services }: ReturnType<typeof fixture>["context"]) =>
        services.lockById.mockResolvedValue(null),
    },
    {
      problem: "inactive service",
      code: "SERVICE_INACTIVE",
      arrange: ({ services }: ReturnType<typeof fixture>["context"]) =>
        services.lockById.mockResolvedValue({ ...service, isActive: false }),
    },
    {
      problem: "inactive slot",
      code: "SLOT_INACTIVE",
      arrange: ({ slots }: ReturnType<typeof fixture>["context"]) =>
        slots.lockById.mockResolvedValue({ ...slot, isActive: false }),
    },
    {
      problem: "started slot",
      code: "SLOT_IN_PAST",
      arrange: ({ slots }: ReturnType<typeof fixture>["context"]) =>
        slots.lockById.mockResolvedValue({ ...slot, startTime: now }),
    },
    {
      problem: "occupied slot",
      code: "SLOT_ALREADY_BOOKED",
      arrange: ({ bookings }: ReturnType<typeof fixture>["context"]) =>
        bookings.findActiveBySlot.mockResolvedValue(record),
    },
  ])("rejects a $problem without creating a record", async ({ code, arrange }) => {
    const { context, bookings } = fixture();
    arrange(context);
    await expect(bookings.create(customer, { slotId })).rejects.toMatchObject({ code });
    expect(context.bookings.createPending).not.toHaveBeenCalled();
  });

  it("applies role and ownership rules and the correct DTO shapes", async () => {
    const { bookings, reads, context, execute } = fixture();
    await expect(bookings.create(admin, { slotId })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      bookings.updateStatus(customer, record.id, { status: "CONFIRMED" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(execute).not.toHaveBeenCalled();
    expect(await bookings.get(customer, record.id)).not.toHaveProperty("customer");
    expect(reads.findById).toHaveBeenCalledWith(record.id, customer.id);
    expect(await bookings.get(admin, record.id)).toMatchObject({ customer: record.customer });
    reads.findById.mockResolvedValue(null);
    await expect(bookings.get(customer, record.id)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
    context.bookings.lockById.mockResolvedValue({ ...record, userId: "different-customer" });
    await expect(bookings.cancel(customer, record.id)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
    expect(context.bookings.saveStatus).not.toHaveBeenCalled();
  });

  it("cancels, confirms, and completes through the freshly locked record", async () => {
    const { bookings, context } = fixture(end);
    const cancelled = await bookings.cancel(admin, record.id);
    expect(cancelled).toMatchObject({ status: "CANCELLED", cancelledAt: end.toISOString() });
    expect(context.bookings.findReference).toHaveBeenCalledBefore(context.services.lockById);
    expect(context.services.lockById).toHaveBeenCalledBefore(context.slots.lockById);
    expect(context.slots.lockById).toHaveBeenCalledBefore(context.bookings.lockById);
    expect(context.bookings.lockById).toHaveBeenCalledBefore(context.bookings.saveStatus);
    expect(context.bookings.saveStatus).toHaveBeenCalledWith(record.id, {
      status: "CANCELLED",
      cancelledAt: end,
    });
    context.bookings.lockById.mockResolvedValue({ ...record, status: "CONFIRMED" });
    expect(await bookings.updateStatus(admin, record.id, { status: "COMPLETED" })).toMatchObject({
      status: "COMPLETED",
      cancelledAt: null,
    });
    expect(
      await fixture().bookings.updateStatus(admin, record.id, { status: "CONFIRMED" }),
    ).toMatchObject({
      status: "CONFIRMED",
      cancelledAt: null,
    });
  });

  it("maps failed transitions without persisting any status change", async () => {
    const { bookings, context } = fixture(start);
    await expect(bookings.cancel(customer, record.id)).rejects.toMatchObject({
      code: "BOOKING_TIME_RESTRICTION",
    });
    await expect(
      bookings.updateStatus(admin, record.id, { status: "COMPLETED" }),
    ).rejects.toMatchObject({ code: "INVALID_BOOKING_TRANSITION" });
    expect(context.bookings.saveStatus).not.toHaveBeenCalled();
  });

  it("delegates list filters to the repository and emits the existing pagination shape", async () => {
    const { bookings, reads } = fixture();
    const query = { page: 2, limit: 1, status: BookingStatus.PENDING };
    expect(await bookings.listMine(customer, query)).toMatchObject({
      page: 2,
      pageSize: 1,
      hasNextPage: true,
      items: [{ id: record.id }],
    });
    expect(reads.list).toHaveBeenCalledWith(query, customer.id);
    expect((await bookings.listAdmin(admin, { ...query, serviceId })).items[0]?.customer).toEqual(
      record.customer,
    );
    expect(reads.list).toHaveBeenCalledWith({ ...query, serviceId });
  });
});

describe("PrismaBookingRepository conflict translation", () => {
  it.each([
    ["P2002", "unique_active_booking", true],
    ["P2002", "bookings_pkey", false],
    ["P2002", undefined, false],
    ["P2028", "unique_active_booking", false],
  ] as const)("handles Prisma %s with constraint %s", async (code, index, mapped) => {
    const failure = new Prisma.PrismaClientKnownRequestError("Infrastructure detail", {
      clientVersion: "test",
      code,
      meta: { driverAdapterError: { cause: { constraint: { index } } } },
    });
    const database = {
      booking: { create: vi.fn().mockRejectedValue(failure) },
    } as unknown as Prisma.TransactionClient;
    const result = new PrismaBookingRepository(database).createPending({
      userId: customer.id,
      slotId,
      priceAtBooking: "1.00",
    });
    if (mapped) {
      await expect(result).rejects.toMatchObject({ code: "SLOT_ALREADY_BOOKED", cause: failure });
    } else {
      await expect(result).rejects.toBe(failure);
    }
  });
});

describe("DashboardService", () => {
  it.each([
    { bookings: [], activeServices: 0, counts: [0, 0, 0, 0] },
    { bookings: [{ status: "CANCELLED", count: 4 }], activeServices: 2, counts: [0, 0, 4, 0] },
    {
      bookings: [
        { status: "PENDING", count: 1 },
        { status: "CONFIRMED", count: 2 },
        { status: "CANCELLED", count: 3 },
        { status: "COMPLETED", count: 4 },
      ],
      activeServices: 5,
      counts: [1, 2, 3, 4],
    },
  ] as const)("maps grouped counts with $activeServices active services", async (input) => {
    const [pendingBookings, confirmedBookings, cancelledBookings, completedBookings] = input.counts;
    const dashboard = new DashboardService({
      readCounts: async () => ({
        bookings: [...input.bookings],
        activeServices: input.activeServices,
      }),
    });
    expect(await dashboard.getStatistics()).toEqual({
      pendingBookings,
      confirmedBookings,
      cancelledBookings,
      completedBookings,
      activeServices: input.activeServices,
      totalBookings: pendingBookings + confirmedBookings + cancelledBookings + completedBookings,
    });
  });
});
