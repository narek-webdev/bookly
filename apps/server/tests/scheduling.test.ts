import {
  adminSlotQuerySchema,
  createServiceSchema,
  createTimeSlotSchema,
  dateRangeQuerySchema,
  idParamsSchema,
  updateServiceSchema,
  updateTimeSlotSchema,
} from "@bookly/shared";
import { describe, expect, it, vi } from "vitest";
import type { ITransactionContext } from "../src/core/interfaces/IUnitOfWork.js";
import { ServiceService } from "../src/modules/services/application/ServiceService.js";
import { SlotService } from "../src/modules/slots/application/SlotService.js";

const serviceInput = {
  name: "Haircut",
  description: "Cut and style",
  price: "5000.00",
  durationMinutes: 30,
};
const serviceId = "e3695cd4-743e-4196-88bf-41f2fbbcbe03";
const slotId = "f3045da5-094e-4fc3-92fa-4add10738093";
const now = new Date("2026-12-06T12:00:00.000Z");
const startTime = new Date("2026-12-07T06:00:00.000Z");
const endTime = new Date("2026-12-07T06:30:00.000Z");

describe("shared scheduling contracts", () => {
  it.each(["0", "0.01", "5000.0", "99999999.99"])("accepts decimal price %s", (price) => {
    expect(createServiceSchema.parse({ ...serviceInput, price }).price).toBe(price);
  });

  it.each(["-0.01", "0.001", "100000000", "1e2", "NaN", "Infinity", ".25", "2.", "1\n", 5])(
    "rejects malformed or unrepresentable price %s",
    (price) =>
      expect(createServiceSchema.safeParse({ ...serviceInput, price }).success).toBe(false),
  );

  it.each([0, -1, 1.5, 1441, "30"])("rejects duration %s", (durationMinutes) => {
    expect(createServiceSchema.safeParse({ ...serviceInput, durationMinutes }).success).toBe(false);
  });

  it("trims service text and rejects blanks, oversized values, and unexpected fields", () => {
    expect(
      createServiceSchema.parse({
        ...serviceInput,
        name: " Haircut ",
        description: " Cut and style ",
      }),
    ).toEqual(serviceInput);
    for (const extra of [
      { name: " " },
      { description: "" },
      { name: "a".repeat(151) },
      { description: "a".repeat(2001) },
      { id: serviceId },
      { createdAt: now.toISOString() },
      { isActive: false },
    ]) {
      expect(createServiceSchema.safeParse({ ...serviceInput, ...extra }).success).toBe(false);
    }
    expect(updateServiceSchema.safeParse({}).success).toBe(false);
    expect(updateServiceSchema.safeParse({ updatedAt: now.toISOString() }).success).toBe(false);
    expect(idParamsSchema.safeParse({ id: "not-a-uuid" }).success).toBe(false);
  });

  it.each([
    "2026-12-07T10:00:00",
    "2026-02-30T06:00:00Z",
    "2026-12-07T24:01:00Z",
    "2026-12-07T06:00:00.0001Z",
    "2026-12-07T06:00:00+04:99",
  ])("rejects timestamp %s", (startTime) => {
    expect(createTimeSlotSchema.safeParse({ startTime }).success).toBe(false);
  });

  it("accepts explicit offsets and UTC, rejects forged interval or ownership fields and empty patches", () => {
    const startTime = "2026-12-07T10:00:00+04:00";
    expect(createTimeSlotSchema.parse({ startTime })).toEqual({ startTime });
    expect(createTimeSlotSchema.parse({ startTime: "2026-12-07T06:00:00Z" })).toBeDefined();
    expect(createTimeSlotSchema.safeParse({ startTime, endTime: startTime }).success).toBe(false);
    expect(updateTimeSlotSchema.safeParse({ serviceId }).success).toBe(false);
    expect(updateTimeSlotSchema.safeParse({}).success).toBe(false);
  });

  it("checks elapsed range length and bounds across offsets and caps admin pagination", () => {
    const from = "2026-12-01T00:00:00Z";
    expect(dateRangeQuerySchema.safeParse({ from, to: "2027-01-01T04:00:00+04:00" }).success).toBe(
      true,
    );
    for (const to of [
      "2026-11-30T23:59:59Z",
      "2026-12-01T04:00:00+04:00",
      "2027-01-01T00:00:00.001Z",
    ]) {
      expect(dateRangeQuerySchema.safeParse({ from, to }).success).toBe(false);
    }
    expect(dateRangeQuerySchema.safeParse({ from }).success).toBe(false);
    expect(adminSlotQuerySchema.parse({ isAvailable: "false" })).toEqual({
      isAvailable: false,
      page: 1,
      pageSize: 25,
    });
    for (const query of [
      { from },
      { pageSize: "101" },
      { page: "0" },
      { page: ["1", "2"] },
      { isActive: "yes" },
      { skip: "1" },
      { serviceId: "invalid" },
    ]) {
      expect(adminSlotQuerySchema.safeParse(query).success).toBe(false);
    }
  });
});

function setup() {
  const service = {
    ...serviceInput,
    id: serviceId,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
  const slot = {
    id: slotId,
    serviceId,
    startTime,
    endTime,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
  const context = {
    services: {
      create: vi.fn<ITransactionContext["services"]["create"]>().mockResolvedValue(service),
      list: vi.fn<ITransactionContext["services"]["list"]>().mockResolvedValue([service]),
      findActiveById: vi
        .fn<ITransactionContext["services"]["findActiveById"]>()
        .mockResolvedValue(service),
      lockById: vi.fn<ITransactionContext["services"]["lockById"]>().mockResolvedValue(service),
      update: vi
        .fn<ITransactionContext["services"]["update"]>()
        .mockImplementation(async (_id, patch) => ({ ...service, ...patch })),
    },
    slots: {
      create: vi.fn<ITransactionContext["slots"]["create"]>().mockResolvedValue(slot),
      findById: vi.fn<ITransactionContext["slots"]["findById"]>().mockResolvedValue(slot),
      lockById: vi.fn<ITransactionContext["slots"]["lockById"]>().mockResolvedValue(slot),
      listAvailable: vi
        .fn<ITransactionContext["slots"]["listAvailable"]>()
        .mockResolvedValue([slot]),
      listAdmin: vi.fn<ITransactionContext["slots"]["listAdmin"]>().mockResolvedValue([]),
      update: vi
        .fn<ITransactionContext["slots"]["update"]>()
        .mockImplementation(async (_id, patch) => ({ ...slot, ...patch })),
    },
    bookings: {
      findActiveBySlot: vi
        .fn<ITransactionContext["bookings"]["findActiveBySlot"]>()
        .mockResolvedValue(null),
      hasHistoryForSlot: vi
        .fn<ITransactionContext["bookings"]["hasHistoryForSlot"]>()
        .mockResolvedValue(false),
      createPending: vi.fn<ITransactionContext["bookings"]["createPending"]>(),
      findById: vi.fn<ITransactionContext["bookings"]["findById"]>(),
      findReference: vi.fn<ITransactionContext["bookings"]["findReference"]>(),
      list: vi.fn<ITransactionContext["bookings"]["list"]>(),
      lockById: vi.fn<ITransactionContext["bookings"]["lockById"]>(),
      saveStatus: vi.fn<ITransactionContext["bookings"]["saveStatus"]>(),
    },
  } satisfies ITransactionContext;
  const execute = vi.fn();
  const work = {
    execute<T>(operation: (transaction: ITransactionContext) => Promise<T>) {
      execute();
      return operation(context);
    },
  };
  return {
    context,
    service,
    slot,
    execute,
    services: new ServiceService(context.services, work),
    slots: new SlotService(context.services, context.slots, work, { now: () => now }),
  };
}

describe("service application workflows", () => {
  it("creates a service inside a transaction and selects only public DTO data", async () => {
    const { context, execute, service, services } = setup();
    context.services.create.mockResolvedValue(
      Object.assign({}, service, { privateField: "fixture" }),
    );
    expect(await services.create(serviceInput)).toEqual({
      ...serviceInput,
      id: serviceId,
      isActive: true,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });
    expect(execute).toHaveBeenCalledOnce();
    expect(context.services.create).toHaveBeenCalledWith(serviceInput);
  });

  it("scopes public and admin reads and treats an inactive public service like a missing service", async () => {
    const { context, service, services } = setup();
    context.services.list
      .mockResolvedValueOnce([service])
      .mockResolvedValueOnce([{ ...service, isActive: false }]);
    expect(await services.listPublic()).toHaveLength(1);
    expect(await services.listAdmin()).toMatchObject([{ isActive: false }]);
    expect(context.services.list.mock.calls).toEqual([[true], [false]]);
    context.services.findActiveById.mockResolvedValue(null);
    await expect(services.getPublicById(serviceId)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
  });

  it("locks before updating, soft deactivates once, and permits reactivation", async () => {
    const { context, services, service } = setup();
    await services.update(serviceId, { durationMinutes: 45, price: "6000.00" });
    expect(context.services.lockById).toHaveBeenCalledBefore(context.services.update);
    await services.deactivate(serviceId);
    context.services.lockById.mockResolvedValue({ ...service, isActive: false });
    await services.deactivate(serviceId);
    expect(context.services.update).toHaveBeenCalledTimes(2);
    expect(await services.update(serviceId, { isActive: true })).toMatchObject({ isActive: true });
    context.services.lockById.mockResolvedValue(null);
    await expect(services.deactivate(serviceId)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
  });
});

describe("slot application workflows", () => {
  it("uses the locked duration and injected clock to calculate an absolute interval", async () => {
    const { context, service, slots, execute } = setup();
    context.services.lockById.mockResolvedValue({ ...service, durationMinutes: 45 });
    await slots.create(serviceId, { startTime: "2026-12-07T10:00:00+04:00" });
    expect(execute).toHaveBeenCalledOnce();
    expect(context.services.lockById).toHaveBeenCalledBefore(context.slots.create);
    expect(context.slots.create).toHaveBeenCalledWith({
      serviceId,
      isActive: true,
      startTime,
      endTime: new Date("2026-12-07T06:45:00Z"),
    });
  });

  it("rejects missing/inactive services and starts at or before now", async () => {
    const { context, service, slots } = setup();
    const input = { startTime: startTime.toISOString() };
    context.services.lockById
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ...service, isActive: false });
    await expect(slots.create(serviceId, input)).rejects.toMatchObject({
      code: "RESOURCE_NOT_FOUND",
    });
    await expect(slots.create(serviceId, input)).rejects.toMatchObject({
      code: "SERVICE_INACTIVE",
    });
    await expect(slots.create(serviceId, { startTime: now.toISOString() })).rejects.toMatchObject({
      code: "SLOT_IN_PAST",
    });
    expect(context.slots.create).not.toHaveBeenCalled();
  });

  it("checks active and historical bookings after the parent and slot locks", async () => {
    const { context, slots } = setup();
    context.bookings.findActiveBySlot.mockResolvedValue({
      id: "booking",
      userId: "customer",
      slotId,
      status: "PENDING",
      priceAtBooking: "5000.00",
    });
    const reschedule = { startTime: "2026-12-07T06:40:00Z" };
    await expect(slots.update(slotId, reschedule)).rejects.toMatchObject({
      code: "SLOT_HAS_BOOKINGS",
    });
    await expect(slots.deactivate(slotId)).rejects.toMatchObject({ code: "SLOT_HAS_BOOKINGS" });
    expect(context.services.lockById).toHaveBeenCalledBefore(context.slots.lockById);
    expect(context.slots.lockById).toHaveBeenCalledBefore(context.bookings.findActiveBySlot);
    context.bookings.findActiveBySlot.mockResolvedValue(null);
    context.bookings.hasHistoryForSlot.mockResolvedValue(true);
    await expect(slots.update(slotId, reschedule)).rejects.toMatchObject({
      code: "SLOT_HAS_HISTORY",
    });
    expect(context.slots.update).not.toHaveBeenCalled();
    await slots.deactivate(slotId);
    expect(context.slots.update).toHaveBeenCalledWith(slotId, { isActive: false });
  });

  it("preserves the stored interval when reactivating or sending the same instant", async () => {
    const { context, service, slot, slots } = setup();
    context.slots.lockById.mockResolvedValueOnce({ ...slot, isActive: false });
    context.services.lockById.mockResolvedValue({ ...service, durationMinutes: 45 });
    expect(await slots.update(slotId, { isActive: true })).toMatchObject({
      endTime: endTime.toISOString(),
    });
    expect(context.slots.update).toHaveBeenLastCalledWith(slotId, { isActive: true });
    await slots.update(slotId, { startTime: "2026-12-07T10:00:00+04:00" });
    expect(context.slots.update).toHaveBeenCalledOnce();
    await slots.update(slotId, { startTime: "2026-12-07T07:00:00Z" });
    expect(context.slots.update).toHaveBeenLastCalledWith(slotId, {
      startTime: new Date("2026-12-07T07:00:00Z"),
      endTime: new Date("2026-12-07T07:45:00Z"),
    });
  });

  it("rejects reactivation for a past slot or inactive service", async () => {
    const { context, service, slot, slots } = setup();
    context.slots.lockById.mockResolvedValue({ ...slot, isActive: false, startTime: now });
    await expect(slots.update(slotId, { isActive: true })).rejects.toMatchObject({
      code: "SLOT_IN_PAST",
    });
    context.services.lockById.mockResolvedValue({ ...service, isActive: false });
    await expect(slots.update(slotId, { isActive: true })).rejects.toMatchObject({
      code: "SERVICE_INACTIVE",
    });
    expect(context.slots.update).not.toHaveBeenCalled();
  });
});
