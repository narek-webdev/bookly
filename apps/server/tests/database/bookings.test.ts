import { randomUUID } from "node:crypto";
import type { BookingStatus } from "@bookly/shared";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedAdministrator } from "../../prisma/seed-data.js";
import { createApp } from "../../src/app.js";
import { loadRootEnvironment, readDatabaseUrl } from "../../src/config/env.js";
import { createContainer } from "../../src/container/index.js";
import { authConfig, origin, password, registration } from "../support/auth.js";

loadRootEnvironment();
const now = new Date("2030-01-02T00:00:00Z");
const future = new Date("2030-01-03T10:00:00Z");
const { database, api } = createContainer(readDatabaseUrl("TEST_DATABASE_URL"), authConfig(), {
  now: () => now,
});
const app = createApp(undefined, api);
const prefix = `booking-${randomUUID()}`;
const emails = ["admin", "first", "second"].map((name) => `${prefix}-${name}@example.test`);
const serviceFilter = { name: { startsWith: prefix } };
const slotFilter = { service: serviceFilter };
const userFilter = { email: { in: emails } };
const workflowTimeout = 90_000;
type Session = { cookie: string; id: string };
let admin: Session;
let first: Session;
let second: Session;
let isolated = false;

function http(method: "get" | "post" | "patch" | "delete", path: string, session?: Session) {
  const result = request(app)[method](`/api/v1${path}`);
  if (session) result.set("Cookie", session.cookie);
  return result.set("Origin", origin);
}

function book(slotId: string, session = first) {
  return http("post", "/bookings", session).send({ slotId });
}

function cancel(id: string, session = first) {
  return http("patch", `/bookings/${id}/cancel`, session);
}

function transition(id: string, status: BookingStatus, session = admin) {
  return http("patch", `/admin/bookings/${id}/status`, session).send({ status });
}

function available(serviceId: string) {
  return http("get", `/services/${serviceId}/slots`).query({
    from: now.toISOString(),
    to: "2030-01-05T00:00:00Z",
  });
}

async function login(email: string): Promise<Session> {
  const result = await http("post", "/auth/login").send({ email, password }).expect(200);
  const cookie = result.get("set-cookie")?.[0]?.split(";")[0] ?? "";
  expect(cookie).toMatch(/^bookly_session=/);
  return { cookie, id: result.body.data.id };
}

beforeAll(async () => {
  const rows = await database.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  if (rows[0]?.name !== "bookly_test")
    throw new Error("Expected the isolated bookly_test database.");
  isolated = true;
  const [adminEmail, firstEmail, secondEmail] = emails as [string, string, string];
  await seedAdministrator(database, {
    ADMIN_EMAIL: adminEmail,
    ADMIN_PASSWORD: password,
    ADMIN_FIRST_NAME: "Integration",
    ADMIN_LAST_NAME: "Administrator",
  });
  await http("post", "/auth/register")
    .send({ ...registration, email: firstEmail })
    .expect(201);
  await http("post", "/auth/register")
    .send({ ...registration, email: secondEmail })
    .expect(201);
  admin = await login(adminEmail);
  first = await login(firstEmail);
  second = await login(secondEmail);
}, workflowTimeout);

afterAll(async () => {
  try {
    if (isolated) {
      await database.$transaction([
        database.booking.deleteMany({ where: { slot: slotFilter } }),
        database.timeSlot.deleteMany({ where: slotFilter }),
        database.service.deleteMany({ where: serviceFilter }),
        database.user.deleteMany({ where: userFilter }),
      ]);
      const counts = await Promise.all([
        database.booking.count({ where: { slot: slotFilter } }),
        database.timeSlot.count({ where: slotFilter }),
        database.service.count({ where: serviceFilter }),
        database.user.count({ where: userFilter }),
      ]);
      expect(counts).toEqual([0, 0, 0, 0]);
    }
  } finally {
    await database.$disconnect();
  }
}, workflowTimeout);

async function fixture(
  label: string,
  options: { serviceActive?: boolean; slotActive?: boolean; start?: Date } = {},
) {
  const { serviceActive = true, slotActive = true, start = future } = options;
  return database.service
    .create({
      data: {
        name: `${prefix}-${label}`,
        description: "Appointment",
        price: "1234.56",
        durationMinutes: 30,
        isActive: serviceActive,
        slots: {
          create: {
            startTime: start,
            endTime: new Date(start.getTime() + 1_800_000),
            isActive: slotActive,
          },
        },
      },
      select: {
        id: true,
        name: true,
        slots: { select: { id: true, startTime: true, endTime: true } },
      },
    })
    .then(({ slots: [slot], ...service }) => ({ service, slot: slot! }));
}

function activeFor(slotId: string) {
  return database.booking.findMany({
    where: { slotId, status: { in: ["PENDING", "CONFIRMED"] } },
    select: { id: true, userId: true, status: true, priceAtBooking: true },
  });
}

describe("Phase 5 HTTP with isolated PostgreSQL", () => {
  it(
    "allows exactly one concurrent booking, then releases the slot and keeps both records",
    async () => {
      const { service, slot } = await fixture("double");
      const responses = await Promise.all([book(slot.id, first), book(slot.id, second)]);
      expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
      const winnerIndex = responses.findIndex(({ status }) => status === 201);
      const winner = winnerIndex === 0 ? first : second;
      const runnerUp = winnerIndex === 0 ? second : first;
      const created = responses[winnerIndex]!.body.data;
      expect(responses.find(({ status }) => status === 409)?.body.error.code).toBe(
        "SLOT_ALREADY_BOOKED",
      );
      expect(created).toEqual({
        id: expect.any(String),
        status: "PENDING",
        priceAtBooking: "1234.56",
        service,
        slot: {
          id: slot.id,
          startTime: slot.startTime.toISOString(),
          endTime: slot.endTime.toISOString(),
        },
        cancelledAt: null,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
      const rows = await activeFor(slot.id);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ id: created.id, userId: winner.id, status: "PENDING" });
      expect(rows[0]?.priceAtBooking.toFixed(2)).toBe("1234.56");
      expect((await available(service.id).expect(200)).body.data).toEqual([]);

      await transition(created.id, "CONFIRMED").expect(200);
      expect((await available(service.id).expect(200)).body.data).toEqual([]);
      const cancelled = (await cancel(created.id, winner).expect(200)).body.data;
      expect(cancelled).toMatchObject({
        id: created.id,
        status: "CANCELLED",
        cancelledAt: now.toISOString(),
      });
      expect((await available(service.id).expect(200)).body.data).toEqual([created.slot]);
      const replacement = (await book(slot.id, runnerUp).expect(201)).body.data;
      expect(await activeFor(slot.id)).toEqual([
        expect.objectContaining({ id: replacement.id, userId: runnerUp.id }),
      ]);
      expect((await http("get", `/bookings/${created.id}`, winner).expect(200)).body.data).toEqual(
        cancelled,
      );
      expect(await database.booking.count({ where: { slotId: slot.id } })).toBe(2);
    },
    workflowTimeout,
  );

  it(
    "rejects authentication, role, CSRF, malformed body, and invalid appointment requests",
    async () => {
      const inactive = await fixture("inactive-slot", { slotActive: false });
      const inactiveService = await fixture("inactive-service", { serviceActive: false });
      const started = await fixture("started", { start: now });
      const body = { slotId: inactive.slot.id };
      await http("post", "/bookings").send(body).expect(401);
      await book(inactive.slot.id, admin).expect(403);
      await book(inactive.slot.id).set("Origin", "https://other.example.test").expect(403);
      for (const input of [
        { ...body, userId: second.id },
        { ...body, price: "1" },
        { ...body, status: "CONFIRMED" },
        { slotId: "bad" },
      ]) {
        await http("post", "/bookings", first).send(input).expect(400);
      }
      await book(randomUUID()).expect(404);
      for (const [slotId, code] of [
        [inactive.slot.id, "SLOT_INACTIVE"],
        [inactiveService.slot.id, "SERVICE_INACTIVE"],
        [started.slot.id, "SLOT_IN_PAST"],
      ] as const) {
        const result = await book(slotId).expect(409);
        expect(result.body.error.code).toBe(code);
      }
      expect(
        await database.booking.count({
          where: { slotId: { in: [inactive.slot.id, inactiveService.slot.id, started.slot.id] } },
        }),
      ).toBe(0);
    },
    workflowTimeout,
  );

  it(
    "keeps historical price and dates, enforces ownership, and filters and paginates both lists",
    async () => {
      const { service, slot } = await fixture("history");
      const booking = (await book(slot.id).expect(201)).body.data;
      const id = booking.id as string;
      await http("get", `/bookings/${id}`, second).expect(404);
      await cancel(id, second).expect(404);
      await transition(id, "CONFIRMED", first).expect(403);
      await transition(id, "COMPLETED", first).expect(403);
      await http("get", "/bookings/me", admin).expect(403);
      await http("get", "/admin/bookings", first).expect(403);
      await http("get", "/bookings/me", first).query({ userId: second.id }).expect(400);
      await http("patch", `/services/${service.id}`, admin)
        .send({ price: "5555.50", durationMinutes: 90 })
        .expect(200);
      await http("delete", `/services/${service.id}`, admin).expect(204);
      await cancel(id).expect(200);
      await http("delete", `/slots/${slot.id}`, admin).expect(204);
      await http("patch", `/slots/${slot.id}`, admin)
        .send({ startTime: "2030-01-04T10:00:00Z" })
        .expect(409);
      const ownerDetail = await http("get", `/bookings/${id}`, first).expect(200);
      expect(ownerDetail.body.data).toMatchObject({
        priceAtBooking: "1234.56",
        slot: booking.slot,
        status: "CANCELLED",
      });
      expect(ownerDetail.body.data).not.toHaveProperty("customer");

      const secondHistory = await http("get", "/bookings/me", second)
        .query({ limit: 100 })
        .expect(200);
      expect(secondHistory.body.data.items).not.toContainEqual(expect.objectContaining({ id }));
      const cancelled = await http("get", "/bookings/me", first)
        .query({ status: "CANCELLED", limit: 100 })
        .expect(200);
      expect(cancelled.body.data.items).toContainEqual(ownerDetail.body.data);
      expect(
        cancelled.body.data.items.every((item: { status: string }) => item.status === "CANCELLED"),
      ).toBe(true);
      const other = await fixture("tie");
      await database.booking.create({
        data: {
          userId: first.id,
          slotId: other.slot.id,
          priceAtBooking: "1",
          createdAt: new Date(booking.createdAt),
        },
      });
      const ordered = await database.booking.findMany({
        where: { userId: first.id },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true },
      });
      const firstPage = (await http("get", "/bookings/me", first).query({ limit: 1 }).expect(200))
        .body.data;
      const secondPage = (
        await http("get", "/bookings/me", first).query({ limit: 1, page: 2 }).expect(200)
      ).body.data;
      expect(firstPage).toMatchObject({
        page: 1,
        pageSize: 1,
        hasNextPage: true,
        items: [ordered[0]],
      });
      expect(secondPage).toMatchObject({
        page: 2,
        pageSize: 1,
        items: [ordered[1]],
      });
      expect(
        (
          await http("get", "/bookings/me", first).query({ limit: 100 }).expect(200)
        ).body.data.items.map((item: { id: string }) => item.id),
      ).toEqual(ordered.map(({ id }) => id));

      const filters = {
        serviceId: service.id,
        status: "CANCELLED",
        from: slot.startTime.toISOString(),
        to: slot.endTime.toISOString(),
        limit: 1,
      };
      const adminDetail = (await http("get", `/bookings/${id}`, admin).expect(200)).body.data;
      expect(adminDetail).toEqual({
        ...ownerDetail.body.data,
        customer: {
          id: first.id,
          firstName: registration.firstName,
          lastName: registration.lastName,
          email: emails[1],
        },
      });
      expect(
        (await http("get", "/admin/bookings", admin).query(filters).expect(200)).body.data,
      ).toEqual({
        items: [adminDetail],
        page: 1,
        pageSize: 1,
        hasNextPage: false,
      });
      expect(
        (
          await http("get", "/admin/bookings", admin)
            .query({ ...filters, page: 2 })
            .expect(200)
        ).body.data.items,
      ).toEqual([]);
      expect(
        (
          await http("get", "/admin/bookings", admin)
            .query({ ...filters, from: now.toISOString(), to: slot.startTime.toISOString() })
            .expect(200)
        ).body.data.items,
      ).toEqual([]);
    },
    workflowTimeout,
  );

  it(
    "applies transition time boundaries, preserves failed writes, and returns real dashboard counts",
    async () => {
      const ended = await fixture("ended", { start: new Date(now.getTime() - 1_800_000) });
      const begun = await fixture("begun", { start: now });
      const upcoming = await fixture("upcoming");
      const [confirmed, pending] = await Promise.all([
        database.booking.create({
          data: {
            userId: first.id,
            slotId: ended.slot.id,
            priceAtBooking: "1",
            status: "CONFIRMED",
          },
        }),
        database.booking.create({
          data: { userId: first.id, slotId: begun.slot.id, priceAtBooking: "1" },
        }),
      ]);
      const newId = (await book(upcoming.slot.id).expect(201)).body.data.id as string;
      await transition(newId, "PENDING").expect(400);
      expect((await transition(newId, "COMPLETED").expect(409)).body.error.code).toBe(
        "INVALID_BOOKING_TRANSITION",
      );
      expect((await transition(pending.id, "CONFIRMED").expect(409)).body.error.code).toBe(
        "BOOKING_TIME_RESTRICTION",
      );
      expect((await cancel(pending.id).expect(409)).body.error.code).toBe(
        "BOOKING_TIME_RESTRICTION",
      );
      expect(await database.booking.findUnique({ where: { id: pending.id } })).toEqual(pending);
      expect((await transition(pending.id, "CANCELLED").expect(200)).body.data.cancelledAt).toBe(
        now.toISOString(),
      );
      await transition(pending.id, "CONFIRMED").expect(409);
      await transition(confirmed.id, "COMPLETED").expect(200);
      await cancel(confirmed.id, admin).expect(409);
      expect(await database.booking.findUnique({ where: { id: confirmed.id } })).toMatchObject({
        status: "COMPLETED",
        cancelledAt: null,
        priceAtBooking: confirmed.priceAtBooking,
      });
      await http("get", "/admin/dashboard").expect(401);
      await http("get", "/admin/dashboard", first).expect(403);
      const dashboard = (await http("get", "/admin/dashboard", admin).expect(200)).body.data;
      const [
        pendingBookings,
        confirmedBookings,
        cancelledBookings,
        completedBookings,
        activeServices,
      ] = (await Promise.all([
        ...(["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED"] as const).map((status) =>
          database.booking.count({ where: { status } }),
        ),
        database.service.count({ where: { isActive: true } }),
      ])) as [number, number, number, number, number];
      expect(dashboard).toEqual({
        pendingBookings,
        confirmedBookings,
        cancelledBookings,
        completedBookings,
        activeServices,
        totalBookings: pendingBookings + confirmedBookings + cancelledBookings + completedBookings,
      });
    },
    workflowTimeout,
  );

  it(
    "serializes booking creation against service deactivation",
    async () => {
      const { service, slot } = await fixture("service-deactivate-race");
      const [creation, deactivation] = await Promise.all([
        book(slot.id),
        http("delete", `/services/${service.id}`, admin),
      ]);
      expect(deactivation.status).toBe(204);
      expect(
        (await database.service.findUniqueOrThrow({ where: { id: service.id } })).isActive,
      ).toBe(false);
      if (creation.status === 201) {
        expect(await activeFor(slot.id)).toEqual([
          expect.objectContaining({ id: creation.body.data.id }),
        ]);
      } else {
        expect(creation.status).toBe(409);
        expect(creation.body.error.code).toBe("SERVICE_INACTIVE");
        expect(await activeFor(slot.id)).toEqual([]);
      }
    },
    workflowTimeout,
  );

  it(
    "serializes booking creation against slot deactivation",
    async () => {
      const { slot } = await fixture("slot-deactivate-race");
      const [creation, deactivation] = await Promise.all([
        book(slot.id),
        http("delete", `/slots/${slot.id}`, admin),
      ]);
      const persisted = await database.timeSlot.findUniqueOrThrow({ where: { id: slot.id } });
      if (creation.status === 201) {
        expect(deactivation.status).toBe(409);
        expect(deactivation.body.error.code).toBe("SLOT_HAS_BOOKINGS");
        expect(persisted.isActive).toBe(true);
        expect(await activeFor(slot.id)).toHaveLength(1);
      } else {
        expect(creation.status).toBe(409);
        expect(creation.body.error.code).toBe("SLOT_INACTIVE");
        expect(deactivation.status).toBe(204);
        expect(persisted.isActive).toBe(false);
        expect(await activeFor(slot.id)).toEqual([]);
      }
    },
    workflowTimeout,
  );

  it(
    "serializes booking creation against price changes",
    async () => {
      const { service, slot } = await fixture("price-race");
      const price = "7890.12";
      const [creation, update] = await Promise.all([
        book(slot.id).expect(201),
        http("patch", `/services/${service.id}`, admin).send({ price }).expect(200),
      ]);
      expect(update.body.data.price).toBe(price);
      expect(["1234.56", price]).toContain(creation.body.data.priceAtBooking);
      expect((await activeFor(slot.id))[0]?.priceAtBooking.toFixed(2)).toBe(
        creation.body.data.priceAtBooking,
      );
      expect(
        (await database.service.findUniqueOrThrow({ where: { id: service.id } })).price.toFixed(2),
      ).toBe(price);
    },
    workflowTimeout,
  );

  it.each(["CONFIRMED", "CANCELLED"] as const)(
    "allows only one concurrent %s transition",
    async (status) => {
      const { slot } = await fixture(`duplicate-${status}`);
      const id = (await book(slot.id).expect(201)).body.data.id as string;
      const write = () => (status === "CANCELLED" ? cancel(id) : transition(id, status));
      const results = await Promise.all([write(), write()]);
      expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
      expect(results.find((result) => result.status === 409)?.body.error.code).toBe(
        "INVALID_BOOKING_TRANSITION",
      );
      expect(await database.booking.findUniqueOrThrow({ where: { id } })).toMatchObject({
        status,
        cancelledAt: status === "CANCELLED" ? now : null,
      });
    },
    workflowTimeout,
  );

  it(
    "serializes concurrent confirmation and cancellation in either valid order",
    async () => {
      const { slot } = await fixture("confirm-cancel");
      const id = (await book(slot.id).expect(201)).body.data.id as string;
      const [confirmation, cancellation] = await Promise.all([
        transition(id, "CONFIRMED"),
        cancel(id),
      ]);
      expect(cancellation.status).toBe(200);
      expect([200, 409]).toContain(confirmation.status);
      if (confirmation.status === 409)
        expect(confirmation.body.error.code).toBe("INVALID_BOOKING_TRANSITION");
      expect(await database.booking.findUniqueOrThrow({ where: { id } })).toMatchObject({
        status: "CANCELLED",
        cancelledAt: now,
      });
    },
    workflowTimeout,
  );

  it(
    "serializes slot rescheduling against booking creation",
    async () => {
      const { slot } = await fixture("reschedule-race");
      const later = "2030-01-04T10:00:00.000Z";
      const [creation, reschedule] = await Promise.all([
        book(slot.id).expect(201),
        http("patch", `/slots/${slot.id}`, admin).send({ startTime: later }),
      ]);
      const stored = await database.timeSlot.findUniqueOrThrow({ where: { id: slot.id } });
      if (reschedule.status === 200) {
        expect(stored.startTime.toISOString()).toBe(later);
      } else {
        expect(reschedule.status).toBe(409);
        expect(reschedule.body.error.code).toBe("SLOT_HAS_BOOKINGS");
        expect(stored.startTime).toEqual(slot.startTime);
      }
      expect(creation.body.data.slot).toMatchObject({
        startTime: stored.startTime.toISOString(),
        endTime: stored.endTime.toISOString(),
      });
      expect(await activeFor(slot.id)).toHaveLength(1);
    },
    workflowTimeout,
  );
});
