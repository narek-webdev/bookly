import { randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  demoServices,
  readAdministrator,
  seedAdministrator,
  seedDemo,
} from "../../prisma/seed-data.js";
import { createDatabaseClient } from "../../src/config/database.js";
import { loadRootEnvironment, readDatabaseUrl } from "../../src/config/env.js";
import { PrismaUnitOfWork } from "../../src/infrastructure/database/PrismaUnitOfWork.js";

loadRootEnvironment();
const databaseUrl = readDatabaseUrl("TEST_DATABASE_URL");
const database = createDatabaseClient(databaseUrl);
const competitor = createDatabaseClient(databaseUrl);
const firstTransaction = new PrismaUnitOfWork(database);
const secondTransaction = new PrismaUnitOfWork(competitor);

const minute = 60_000;
let serviceId: string;
let firstUserId: string;
let secondUserId: string;
let verifiedDatabase = false;
const seedEmails: string[] = [];

function slot(startTime: Date, duration = 30) {
  return {
    serviceId,
    startTime,
    endTime: new Date(startTime.getTime() + duration * minute),
    isActive: true,
  };
}

function rendezvous() {
  let release: (() => void) | undefined;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  let arrivals = 0;
  return async () => {
    if (++arrivals === 2) release?.();
    await ready;
  };
}

function assertOneWinner<T>(results: PromiseSettledResult<T>[]) {
  expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  const rejected = results.find((result) => result.status === "rejected");
  expect(rejected).toBeDefined();
  return rejected?.reason as unknown;
}

async function createCustomer(id: string) {
  return database.user.create({
    data: {
      id,
      firstName: "Integration",
      lastName: "Fixture",
      email: `${id}@example.test`,
      passwordHash: "unused-fixture-hash",
    },
  });
}

beforeAll(async () => {
  try {
    const targets = await Promise.all(
      [database, competitor].map(
        (client) => client.$queryRaw<{ database: string }[]>`SELECT current_database() AS database`,
      ),
    );
    verifiedDatabase = targets.every((rows) => rows[0]?.database === "bookly_test");
  } catch {
    throw new Error("Could not connect to the dedicated PostgreSQL test database.");
  }
  if (!verifiedDatabase) throw new Error("The connected database must be bookly_test.");
}, 30_000);

beforeEach(async () => {
  serviceId = randomUUID();
  firstUserId = randomUUID();
  secondUserId = randomUUID();
  await Promise.all([
    database.service.create({
      data: {
        id: serviceId,
        name: "Integration",
        description: "Fixture",
        durationMinutes: 30,
        price: "1234.56",
      },
    }),
    createCustomer(firstUserId),
    createCustomer(secondUserId),
  ]);
}, 30_000);

afterEach(async () => {
  if (!verifiedDatabase) return;
  await database.$transaction([
    database.booking.deleteMany({ where: { userId: { in: [firstUserId, secondUserId] } } }),
    database.timeSlot.deleteMany({ where: { serviceId } }),
    database.service.deleteMany({ where: { id: serviceId } }),
    database.user.deleteMany({
      where: {
        OR: [{ id: { in: [firstUserId, secondUserId] } }, { email: { in: seedEmails.splice(0) } }],
      },
    }),
  ]);
}, 30_000);

afterAll(async () => {
  await Promise.all([database.$disconnect(), competitor.$disconnect()]);
});

describe("PostgreSQL constraints and transactions", () => {
  it("enforces all four CHECK constraints", async () => {
    const start = new Date(Date.now() + 60 * minute);
    const reference = await database.timeSlot.create({ data: slot(start) });
    const writes = [
      () => database.service.update({ where: { id: serviceId }, data: { durationMinutes: 0 } }),
      () => database.service.update({ where: { id: serviceId }, data: { price: "-0.01" } }),
      () => database.timeSlot.update({ where: { id: reference.id }, data: { endTime: start } }),
      () =>
        database.booking.create({
          data: { slotId: reference.id, userId: firstUserId, priceAtBooking: "-0.01" },
        }),
    ];
    for (const write of writes) {
      await expect(write()).rejects.toMatchObject({
        meta: { driverAdapterError: { cause: { originalCode: "23514" } } },
      });
    }
  }, 30_000);

  it("permits adjacent slots and inactive overlaps, and restricts parent deletion", async () => {
    const start = new Date(Date.now() + 60 * minute);
    const first = await database.timeSlot.create({ data: slot(start) });
    const second = await database.timeSlot.create({ data: slot(first.endTime) });
    const inactive = await database.timeSlot.create({ data: { ...slot(start), isActive: false } });
    expect(second.startTime).toEqual(first.endTime);
    expect(inactive.isActive).toBe(false);
    await expect(database.service.delete({ where: { id: serviceId } })).rejects.toMatchObject({
      code: "P2003",
    });
  }, 30_000);

  it.each(["user", "slot"] as const)(
    "rejects deletion of a booked %s",
    async (parent) => {
      const reference = await database.timeSlot.create({
        data: slot(new Date(Date.now() + 60 * minute)),
      });
      const booking = await database.booking.create({
        data: { userId: firstUserId, slotId: reference.id, priceAtBooking: "1234.56" },
        select: { id: true },
      });

      const deletion =
        parent === "user"
          ? database.user.delete({ where: { id: firstUserId }, select: { id: true } })
          : database.timeSlot.delete({ where: { id: reference.id }, select: { id: true } });
      await expect(deletion).rejects.toMatchObject({
        code: "P2003",
        meta: {
          driverAdapterError: {
            cause: { constraint: { index: `bookings_${parent}_id_fkey` } },
          },
        },
      });
      expect(
        await database.booking.findUnique({
          where: { id: booking.id },
          select: { userId: true, slotId: true },
        }),
      ).toEqual({ userId: firstUserId, slotId: reference.id });
    },
    30_000,
  );

  it("allows one active booking across two concurrent transactions", async () => {
    const reference = await database.timeSlot.create({
      data: slot(new Date(Date.now() + 60 * minute)),
    });
    const waitForBoth = rendezvous();
    const book = (work: PrismaUnitOfWork, userId: string) =>
      work.execute(async ({ bookings }) => {
        await waitForBoth();
        return bookings.createPending({ userId, slotId: reference.id, priceAtBooking: "1234.56" });
      });

    const results = await Promise.allSettled([
      book(firstTransaction, firstUserId),
      book(secondTransaction, secondUserId),
    ]);
    expect(assertOneWinner(results)).toMatchObject({
      code: "SLOT_ALREADY_BOOKED",
      cause: {
        code: "P2002",
        meta: { driverAdapterError: { cause: { constraint: { index: "unique_active_booking" } } } },
      },
    });
    expect(
      await database.booking.count({
        where: { slotId: reference.id, status: { in: ["PENDING", "CONFIRMED"] } },
      }),
    ).toBe(1);
  }, 30_000);

  it("allows one active slot across two concurrent overlapping inserts", async () => {
    const start = new Date(Date.now() + 60 * minute);
    const waitForBoth = rendezvous();
    const insert = (work: PrismaUnitOfWork, startTime: Date) =>
      work.execute(async ({ slots }) => {
        await waitForBoth();
        return slots.create(slot(startTime));
      });
    const results = await Promise.allSettled([
      insert(firstTransaction, start),
      insert(secondTransaction, new Date(start.getTime() + 10 * minute)),
    ]);
    expect(assertOneWinner(results)).toMatchObject({
      code: "SLOT_OVERLAP",
      cause: { meta: { driverAdapterError: { cause: { originalCode: "23P01" } } } },
    });
    expect(await database.timeSlot.count({ where: { serviceId, isActive: true } })).toBe(1);
  }, 30_000);

  it("rolls back repository writes together and exposes Decimal prices as strings", async () => {
    const start = new Date(Date.now() + 60 * minute);
    await expect(
      firstTransaction.execute(async ({ services, slots, bookings }) => {
        const service = await services.lockById(serviceId);
        if (!service) throw new Error("Fixture service is missing.");
        expect(service?.price).toBe("1234.56");
        const created = await slots.create(slot(start));
        const locked = await slots.lockById(created.id);
        expect(locked?.serviceId).toBe(serviceId);
        await bookings.createPending({
          userId: firstUserId,
          slotId: created.id,
          priceAtBooking: service.price,
        });
        expect((await bookings.findActiveBySlot(created.id))?.priceAtBooking).toBe("1234.56");
        throw new Error("abort fixture");
      }),
    ).rejects.toThrow("abort fixture");
    expect(await database.timeSlot.count({ where: { serviceId } })).toBe(0);
    expect(await database.booking.count({ where: { userId: firstUserId } })).toBe(0);
  }, 30_000);

  it("keeps cancelled booking history and allows a fresh active row", async () => {
    const reference = await database.timeSlot.create({
      data: slot(new Date(Date.now() + 60 * minute)),
    });
    const old = await database.booking.create({
      data: {
        userId: firstUserId,
        slotId: reference.id,
        priceAtBooking: "1234.56",
        status: "CANCELLED",
      },
    });
    await database.service.update({ where: { id: serviceId }, data: { price: "1300.00" } });
    const current = await firstTransaction.execute(({ bookings }) =>
      bookings.createPending({
        userId: secondUserId,
        slotId: reference.id,
        priceAtBooking: "1300.00",
      }),
    );
    expect(current.priceAtBooking).toBe("1300.00");
    expect(
      (await database.booking.findUniqueOrThrow({ where: { id: old.id } })).priceAtBooking.toFixed(
        2,
      ),
    ).toBe("1234.56");
  }, 30_000);

  it("creates an administrator once and retains the original bcrypt hash", async () => {
    const email = `${randomUUID()}@example.test`;
    seedEmails.push(email);
    const seed = readAdministrator({
      ADMIN_EMAIL: email.toUpperCase(),
      ADMIN_PASSWORD: "test-password-one",
      ADMIN_FIRST_NAME: "Integration",
      ADMIN_LAST_NAME: "Administrator",
    });
    await expect(seedAdministrator(database, seed)).resolves.toBe(true);
    const before = await database.user.findUniqueOrThrow({ where: { email } });
    await expect(
      seedAdministrator(competitor, { ...seed, ADMIN_PASSWORD: "test-password-two" }),
    ).resolves.toBe(false);
    const after = await database.user.findUniqueOrThrow({ where: { email } });
    expect(after.id).toBe(before.id);
    expect(after.role).toBe("ADMIN");
    expect(after.passwordHash).toBe(before.passwordHash);
    expect(await bcrypt.compare(seed.ADMIN_PASSWORD, after.passwordHash)).toBe(true);
  }, 30_000);

  it("does not promote a customer when their email is used for the administrator seed", async () => {
    const email = `${firstUserId}@example.test`;
    await expect(
      seedAdministrator(
        database,
        readAdministrator({
          ADMIN_EMAIL: email,
          ADMIN_PASSWORD: "test-password",
          ADMIN_FIRST_NAME: "Integration",
          ADMIN_LAST_NAME: "Administrator",
        }),
      ),
    ).rejects.toThrow(/customer account/);
    expect((await database.user.findUniqueOrThrow({ where: { email } })).role).toBe("CUSTOMER");
  }, 30_000);

  it("seeds valid, available demo slots and preserves the rows on a same-day rerun", async () => {
    const now = new Date("2035-05-12T20:00:00.000Z");
    const serviceIds = demoServices.map(({ id }) => id);
    const where = { id: { in: serviceIds } };
    const readDemo = () =>
      database.service.findMany({
        where,
        orderBy: { id: "asc" },
        include: {
          slots: {
            orderBy: { startTime: "asc" },
            include: { bookings: { where: { status: { in: ["PENDING", "CONFIRMED"] } } } },
          },
        },
      });

    expect(await database.service.count({ where })).toBe(0);
    try {
      expect(await seedDemo(database, now)).toBe(27);
      const services = await readDemo();
      expect(services).toHaveLength(3);
      for (const service of services) {
        expect(service.isActive).toBe(true);
        expect(service.price.gte(0)).toBe(true);
        expect(service.durationMinutes).toBeGreaterThan(0);
        expect(service.slots.map(({ startTime }) => startTime.toISOString())).toEqual([
          "2035-05-13T06:00:00.000Z",
          "2035-05-13T09:00:00.000Z",
          "2035-05-13T12:00:00.000Z",
          "2035-05-14T06:00:00.000Z",
          "2035-05-14T09:00:00.000Z",
          "2035-05-14T12:00:00.000Z",
          "2035-05-15T06:00:00.000Z",
          "2035-05-15T09:00:00.000Z",
          "2035-05-15T12:00:00.000Z",
        ]);
        for (const timeSlot of service.slots) {
          expect(timeSlot.isActive).toBe(true);
          expect(timeSlot.bookings).toHaveLength(0);
          expect(timeSlot.endTime.getTime() - timeSlot.startTime.getTime()).toBe(
            service.durationMinutes * minute,
          );
        }
      }
      expect(await seedDemo(competitor, new Date("2035-05-12T23:59:00.000Z"))).toBe(0);
      expect(await readDemo()).toEqual(services);
    } finally {
      await database.$transaction([
        database.timeSlot.deleteMany({ where: { serviceId: { in: serviceIds } } }),
        database.service.deleteMany({ where }),
      ]);
    }
  }, 90_000);
});
