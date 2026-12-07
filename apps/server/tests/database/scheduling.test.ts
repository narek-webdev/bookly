import { randomUUID } from "node:crypto";
import type { TimeSlotDTO, AdminTimeSlotDTO, PaginatedDTO } from "@bookly/shared";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedAdministrator } from "../../prisma/seed-data.js";
import { createApp } from "../../src/app.js";
import { loadRootEnvironment, readDatabaseUrl } from "../../src/config/env.js";
import { createContainer } from "../../src/container/index.js";
import { authConfig, origin, password, registration } from "../support/auth.js";

loadRootEnvironment();
const now = new Date("2030-01-01T00:00:00Z");
const { database, api } = createContainer(readDatabaseUrl("TEST_DATABASE_URL"), authConfig(), {
  now: () => now,
});
const app = createApp(undefined, api);
const base = "/api/v1";
const prefix = `scheduling-${randomUUID()}`;
const adminEmail = `${prefix}-admin@example.test`;
const customerEmail = `${prefix}-customer@example.test`;
const serviceFilter = { name: { startsWith: prefix } };
const userFilter = { email: { in: [adminEmail, customerEmail] } };
const createInput = { description: "Appointment", durationMinutes: 30, price: "5000.00" };
const missing = randomUUID();
let isolated = false;
let adminCookie: string;
let customerCookie: string;
let customerId: string;

function login(email: string) {
  return request(app).post(`${base}/auth/login`).set("Origin", origin).send({ email, password });
}

beforeAll(async () => {
  const rows = await database.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
  if (rows[0]?.name !== "bookly_test")
    throw new Error("Expected the isolated bookly_test database.");
  isolated = true;
  await seedAdministrator(database, {
    ADMIN_EMAIL: adminEmail,
    ADMIN_PASSWORD: password,
    ADMIN_FIRST_NAME: "Integration",
    ADMIN_LAST_NAME: "Administrator",
  });
  const registrationResult = await request(app)
    .post(`${base}/auth/register`)
    .set("Origin", origin)
    .send({ ...registration, email: customerEmail })
    .expect(201);
  customerId = registrationResult.body.data.id;
  const adminLogin = await login(adminEmail).expect(200);
  const customerLogin = await login(customerEmail).expect(200);
  adminCookie = adminLogin.get("set-cookie")?.[0]?.split(";")[0] ?? "";
  customerCookie = customerLogin.get("set-cookie")?.[0]?.split(";")[0] ?? "";
  expect(adminCookie).toMatch(/^bookly_session=/);
  expect(customerCookie).toMatch(/^bookly_session=/);
}, 30_000);

afterAll(async () => {
  try {
    if (isolated) {
      const slotFilter = { service: serviceFilter };
      await database.booking.deleteMany({ where: { slot: slotFilter } });
      await database.timeSlot.deleteMany({ where: slotFilter });
      await database.service.deleteMany({ where: serviceFilter });
      await database.user.deleteMany({ where: userFilter });
      expect(await database.service.count({ where: serviceFilter })).toBe(0);
      expect(await database.user.count({ where: userFilter })).toBe(0);
    }
  } finally {
    await database.$disconnect();
  }
}, 30_000);

function write(
  method: "post" | "patch" | "delete",
  path: string,
  cookie = adminCookie,
  from = origin,
) {
  const client = request(app);
  return client[method](base + path)
    .set("Cookie", cookie)
    .set("Origin", from);
}

async function service(label: string): Promise<string> {
  const result = await write("post", "/services")
    .send({ ...createInput, name: `${prefix}-${label}` })
    .expect(201);
  return result.body.data.id;
}

function createSlot(serviceId: string, startTime: string) {
  return write("post", `/services/${serviceId}/slots`).send({ startTime });
}

async function slot(serviceId: string, startTime: string): Promise<TimeSlotDTO> {
  return (await createSlot(serviceId, startTime).expect(201)).body.data;
}

function availability(
  serviceId: string,
  from = "2030-01-01T00:00:00Z",
  to = "2030-01-05T00:00:00Z",
) {
  return request(app).get(`${base}/services/${serviceId}/slots`).query({ from, to });
}

function adminSlots(query: Record<string, string | number>) {
  return request(app).get(`${base}/admin/slots`).set("Cookie", adminCookie).query(query);
}

async function booking(
  slotId: string,
  status: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED",
) {
  return database.booking.create({
    data: { userId: customerId, slotId, status, priceAtBooking: createInput.price },
  });
}

// These scenarios sequence several HTTP requests and database round trips over Neon.
const workflowTimeout = 90_000;

describe("Phase 4 HTTP with isolated PostgreSQL", () => {
  it(
    "discovers active services, supports admin CRUD, and persists decimal strings",
    async () => {
      const id = await service("lifecycle");
      const another = await service("alphabetical");
      const response = await request(app).get(`${base}/services/${id}`).expect(200);
      expect(response.body).toEqual({
        success: true,
        data: {
          ...createInput,
          name: `${prefix}-lifecycle`,
          id,
          isActive: true,
          createdAt: expect.any(String),
          updatedAt: expect.any(String),
        },
      });
      const listed = (await request(app).get(`${base}/services`).expect(200)).body.data as {
        id: string;
      }[];
      expect(
        listed.filter((entry) => [id, another].includes(entry.id)).map((entry) => entry.id),
      ).toEqual([another, id]);
      expect((await database.service.findUniqueOrThrow({ where: { id } })).price.toFixed(2)).toBe(
        "5000.00",
      );

      const updated = await write("patch", `/services/${id}`)
        .send({ price: "6500.5", durationMinutes: 45 })
        .expect(200);
      expect(updated.body.data).toMatchObject({ price: "6500.50", durationMinutes: 45 });
      const deleted = await write("delete", `/services/${id}`).expect(204);
      expect(deleted.text).toBe("");
      const inactive = await database.service.findUniqueOrThrow({ where: { id } });
      expect(inactive.isActive).toBe(false);
      await write("delete", `/services/${id}`).expect(204);
      expect(await database.service.findUniqueOrThrow({ where: { id } })).toEqual(inactive);
      await request(app).get(`${base}/services/${id}`).expect(404);
      await availability(id).expect(404);
      expect((await request(app).get(`${base}/services`).expect(200)).body.data).not.toContainEqual(
        expect.objectContaining({ id }),
      );
      expect(
        (await request(app).get(`${base}/admin/services`).set("Cookie", adminCookie).expect(200))
          .body.data,
      ).toContainEqual(expect.objectContaining({ id, isActive: false }));
      await write("patch", `/services/${id}`).send({ isActive: true }).expect(200);
      expect(
        (await request(app).get(`${base}/services/${id}`).expect(200)).body.data.isActive,
      ).toBe(true);
    },
    workflowTimeout,
  );

  it(
    "enforces authentication, persisted roles, and Origin on every mutation and protects admin reads",
    async () => {
      const paths = [
        ["post", "/services"],
        ["patch", `/services/${missing}`],
        ["delete", `/services/${missing}`],
        ["post", `/services/${missing}/slots`],
        ["patch", `/slots/${missing}`],
        ["delete", `/slots/${missing}`],
      ] as const;
      for (const [method, path] of paths) {
        expect((await write(method, path, "").expect(401)).body.error.code).toBe("UNAUTHORIZED");
        expect((await write(method, path, customerCookie).expect(403)).body.error.code).toBe(
          "FORBIDDEN",
        );
        expect(
          (await write(method, path, adminCookie, "https://other.example.test").expect(403)).body
            .error.code,
        ).toBe("CSRF_VALIDATION_FAILED");
      }
      for (const path of ["/admin/services", "/admin/slots"]) {
        await request(app)
          .get(base + path)
          .expect(401);
        await request(app)
          .get(base + path)
          .set("Cookie", customerCookie)
          .expect(403);
      }
    },
    workflowTimeout,
  );

  it(
    "validates bodies, route UUIDs and queries with safe error envelopes",
    async () => {
      await write("post", "/services")
        .send({ ...createInput, name: " ", price: "5e3" })
        .expect(400);
      await write("patch", `/services/${missing}`).send({}).expect(400);
      await write("patch", `/slots/${missing}`).send({ serviceId: missing }).expect(400);
      await write("post", `/services/${missing}/slots`)
        .send({ startTime: "2030-01-02T10:00:00" })
        .expect(400);
      await write("post", `/services/${missing}/slots`)
        .send({ startTime: now.toISOString(), endTime: now.toISOString() })
        .expect(400);
      for (const url of ["/services/nope", "/services/nope/slots"]) {
        expect(
          (
            await request(app)
              .get(base + url)
              .expect(400)
          ).body,
        ).toMatchObject({
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            details: [{ field: "id", message: expect.any(String) }],
          },
        });
      }
      await write("delete", "/slots/nope").expect(400);
      await write("delete", `/slots/${missing}`).expect(404);
      await write("delete", `/services/${missing}`).expect(404);
      await createSlot(missing, "2030-01-02T10:00:00Z").expect(404);
      expect((await availability(missing).expect(404)).body.error.code).toBe("RESOURCE_NOT_FOUND");
      const reversed = await availability(
        missing,
        "2030-01-04T00:00:00Z",
        "2030-01-02T00:00:00Z",
      ).expect(400);
      expect(reversed.body.error.code).toBe("INVALID_DATE_RANGE");
      expect((await adminSlots({ from: "2030-01-04T00:00:00Z" }).expect(400)).body.error.code).toBe(
        "INVALID_DATE_RANGE",
      );
      await adminSlots({ pageSize: 101 }).expect(400);
    },
    workflowTimeout,
  );

  it(
    "preserves booking history and original intervals across service and slot changes",
    async () => {
      const serviceId = await service("history");
      const pending = await slot(serviceId, "2030-01-02T10:00:00+04:00");
      const confirmed = await slot(serviceId, "2030-01-02T10:30:00+04:00");
      const cancelled = await slot(serviceId, "2030-01-02T11:00:00+04:00");
      const completed = await slot(serviceId, "2030-01-02T11:30:00+04:00");
      const originals = await Promise.all([
        booking(pending.id, "PENDING"),
        booking(confirmed.id, "CONFIRMED"),
        booking(cancelled.id, "CANCELLED"),
        booking(completed.id, "COMPLETED"),
      ]);
      expect(pending).toMatchObject({
        startTime: "2030-01-02T06:00:00.000Z",
        endTime: "2030-01-02T06:30:00.000Z",
      });
      expect((await availability(serviceId).expect(200)).body.data).toEqual(
        [cancelled, completed].map(({ id, startTime, endTime }) => ({ id, startTime, endTime })),
      );

      for (const active of [pending, confirmed]) {
        const path = `/slots/${active.id}`;
        expect((await write("delete", path).expect(409)).body.error.code).toBe("SLOT_HAS_BOOKINGS");
        expect(
          (await write("patch", path).send({ isActive: false }).expect(409)).body.error.code,
        ).toBe("SLOT_HAS_BOOKINGS");
        expect(
          (await write("patch", path).send({ startTime: "2030-01-04T12:00:00Z" }).expect(409)).body
            .error.code,
        ).toBe("SLOT_HAS_BOOKINGS");
      }
      for (const historic of [cancelled, completed]) {
        expect(
          (
            await write("patch", `/slots/${historic.id}`)
              .send({ startTime: "2030-01-04T14:00:00Z" })
              .expect(409)
          ).body.error.code,
        ).toBe("SLOT_HAS_HISTORY");
      }

      await write("patch", `/services/${serviceId}`)
        .send({ durationMinutes: 60, price: "7000.00" })
        .expect(200);
      const later = await slot(serviceId, "2030-01-02T12:00:00Z");
      expect(later.endTime).toBe("2030-01-02T13:00:00.000Z");
      await write("delete", `/services/${serviceId}`).expect(204);
      expect(
        (await createSlot(serviceId, "2030-01-02T15:00:00Z").expect(409)).body.error.code,
      ).toBe("SERVICE_INACTIVE");
      await availability(serviceId).expect(404);
      await write("delete", `/slots/${cancelled.id}`).expect(204);
      expect(
        (await write("patch", `/slots/${cancelled.id}`).send({ isActive: true }).expect(409)).body
          .error.code,
      ).toBe("SERVICE_INACTIVE");
      for (const original of originals) {
        expect(await database.booking.findUniqueOrThrow({ where: { id: original.id } })).toEqual(
          original,
        );
      }
      for (const original of [pending, confirmed, cancelled, completed]) {
        const row = await database.timeSlot.findUniqueOrThrow({ where: { id: original.id } });
        expect(row.startTime.toISOString()).toBe(original.startTime);
        expect(row.endTime.toISOString()).toBe(original.endTime);
      }
      const admin = (await adminSlots({ serviceId, isAvailable: "false" }).expect(200)).body
        .data as PaginatedDTO<AdminTimeSlotDTO>;
      expect(admin.items).toHaveLength(5);
      expect(admin.items[0]).toMatchObject({
        id: pending.id,
        serviceName: `${prefix}-history`,
        isActive: true,
        isAvailable: false,
        hasBookingHistory: true,
        hasActiveBooking: true,
      });
      expect(admin.items[0]).not.toHaveProperty("bookings");
      expect(admin.items[0]).not.toHaveProperty("userId");
    },
    workflowTimeout,
  );

  it(
    "handles Asia/Yerevan midnight, exact bounds, future checks and admin pagination",
    async () => {
      const serviceId = await service("availability");
      const spanning = await slot(serviceId, "2030-01-01T23:50:00+04:00");
      const boundary = await slot(serviceId, "2030-01-02T00:20:00+04:00");
      const inactive = await slot(serviceId, "2030-01-02T01:00:00+04:00");
      const past = await database.timeSlot.create({
        data: {
          serviceId,
          startTime: new Date("2029-12-31T23:00:00Z"),
          endTime: new Date("2029-12-31T23:30:00Z"),
        },
      });
      expect(spanning.endTime).toBe("2030-01-01T20:20:00.000Z");
      expect((await createSlot(serviceId, now.toISOString()).expect(409)).body.error.code).toBe(
        "SLOT_IN_PAST",
      );
      await write("delete", `/slots/${inactive.id}`).expect(204);
      await write("delete", `/slots/${inactive.id}`).expect(204);
      const acrossMidnight = await availability(
        serviceId,
        "2030-01-01T23:50:00+04:00",
        "2030-01-01T20:20:00Z",
      ).expect(200);
      expect(acrossMidnight.body.data).toEqual([
        { id: spanning.id, startTime: spanning.startTime, endTime: spanning.endTime },
      ]);
      const midnight = await availability(
        serviceId,
        "2030-01-02T00:00:00+04:00",
        "2030-01-03T00:00:00+04:00",
      ).expect(200);
      expect(midnight.body.data.map(({ id }: { id: string }) => id)).toEqual([boundary.id]);
      const withPast = await availability(serviceId, "2029-12-31T00:00:00Z").expect(200);
      expect(withPast.body.data.map(({ id }: { id: string }) => id)).toEqual([
        spanning.id,
        boundary.id,
      ]);

      const filters = { serviceId, isAvailable: "true", isActive: "true", pageSize: 1 };
      const first = (await adminSlots(filters).expect(200)).body.data;
      const second = (await adminSlots({ ...filters, page: 2 }).expect(200)).body.data;
      expect(first).toMatchObject({
        items: [{ id: spanning.id, isAvailable: true }],
        page: 1,
        pageSize: 1,
        hasNextPage: true,
      });
      expect(second).toMatchObject({
        items: [{ id: boundary.id }],
        page: 2,
        pageSize: 1,
        hasNextPage: false,
      });
      expect(
        (await adminSlots({ serviceId, isAvailable: "false", isActive: "false" }).expect(200)).body
          .data.items,
      ).toMatchObject([{ id: inactive.id, hasBookingHistory: false, isAvailable: false }]);
      expect(
        (await adminSlots({ serviceId, isAvailable: "false", isActive: "true" }).expect(200)).body
          .data.items,
      ).toMatchObject([{ id: past.id, isAvailable: false }]);
      expect(
        (
          await adminSlots({ serviceId, from: boundary.startTime, to: inactive.startTime }).expect(
            200,
          )
        ).body.data.items,
      ).toMatchObject([{ id: boundary.id }]);
      await write("delete", `/slots/${past.id}`).expect(204);
      expect(
        (await write("patch", `/slots/${past.id}`).send({ isActive: true }).expect(409)).body.error
          .code,
      ).toBe("SLOT_IN_PAST");
    },
    workflowTimeout,
  );

  it(
    "allows different-service and inactive overlaps, rejects reactivation overlaps, and reschedules eligible slots",
    async () => {
      const serviceId = await service("overlap-primary");
      const otherId = await service("overlap-other");
      const startTime = "2030-01-04T10:00:00Z";
      const first = await slot(serviceId, startTime);
      await slot(otherId, startTime);
      await write("delete", `/slots/${first.id}`).expect(204);
      const replacement = await slot(serviceId, startTime);
      const collision = await write("patch", `/slots/${first.id}`)
        .send({ isActive: true })
        .expect(409);
      expect(collision.body).toEqual({
        success: false,
        error: { code: "SLOT_OVERLAP", message: expect.any(String) },
      });
      expect(await database.timeSlot.count({ where: { serviceId, isActive: false } })).toBe(1);
      await write("patch", `/services/${serviceId}`).send({ durationMinutes: 60 }).expect(200);
      await write("patch", `/slots/${replacement.id}`)
        .send({ startTime: "2030-01-04T10:30:00Z" })
        .expect(200);
      const reactivated = await write("patch", `/slots/${first.id}`)
        .send({ isActive: true })
        .expect(200);
      expect(reactivated.body.data).toMatchObject({
        isActive: true,
        startTime: first.startTime,
        endTime: first.endTime,
      });
      expect(
        await database.timeSlot.findUniqueOrThrow({ where: { id: replacement.id } }),
      ).toMatchObject({
        startTime: new Date("2030-01-04T10:30:00Z"),
        endTime: new Date("2030-01-04T11:30:00Z"),
      });
      const rescheduleOverlap = await write("patch", `/slots/${replacement.id}`)
        .send({ startTime: "2030-01-04T10:15:00Z" })
        .expect(409);
      expect(rescheduleOverlap.body.error.code).toBe("SLOT_OVERLAP");
    },
    workflowTimeout,
  );

  it(
    "commits exactly one of two overlapping HTTP slot creations",
    async () => {
      const serviceId = await service("concurrent-overlap");
      const results = await Promise.all([
        createSlot(serviceId, "2030-01-05T10:00:00Z"),
        createSlot(serviceId, "2030-01-05T10:15:00Z"),
      ]);
      expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
      const rejected = results.find(({ status }) => status === 409);
      expect(rejected?.body).toEqual({
        success: false,
        error: {
          code: "SLOT_OVERLAP",
          message: "An active slot for this service overlaps the requested interval.",
        },
      });
      const stored = await database.timeSlot.findMany({ where: { serviceId } });
      expect(stored).toMatchObject([
        { id: results.find(({ status }) => status === 201)?.body.data.id, isActive: true },
      ]);
    },
    workflowTimeout,
  );

  it(
    "commits both concurrent adjacent HTTP slot creations",
    async () => {
      const serviceId = await service("concurrent-adjacent");
      await Promise.all([
        createSlot(serviceId, "2030-01-05T10:00:00Z").expect(201),
        createSlot(serviceId, "2030-01-05T10:30:00Z").expect(201),
      ]);
      const rows = await database.timeSlot.findMany({
        where: { serviceId, isActive: true },
        orderBy: { startTime: "asc" },
      });
      expect(rows).toHaveLength(2);
      expect(rows[0]?.endTime).toEqual(rows[1]?.startTime);
    },
    workflowTimeout,
  );

  it(
    "serializes slot creation with service deactivation and duration changes",
    async () => {
      const disabledId = await service("concurrent-deactivation");
      const time = "2030-01-05T12:00:00Z";
      const [creation] = await Promise.all([
        createSlot(disabledId, time),
        write("delete", `/services/${disabledId}`).expect(204),
      ]);
      expect([201, 409]).toContain(creation.status);
      if (creation.status === 409) expect(creation.body.error.code).toBe("SERVICE_INACTIVE");
      expect(await database.service.findUniqueOrThrow({ where: { id: disabledId } })).toMatchObject(
        {
          isActive: false,
        },
      );
      expect(await database.timeSlot.count({ where: { serviceId: disabledId } })).toBe(
        creation.status === 201 ? 1 : 0,
      );
      await availability(disabledId).expect(404);
      expect(
        (await createSlot(disabledId, "2030-01-05T16:00:00Z").expect(409)).body.error.code,
      ).toBe("SERVICE_INACTIVE");

      const editableId = await service("concurrent-duration");
      const [scheduled] = await Promise.all([
        slot(editableId, time),
        write("patch", `/services/${editableId}`).send({ durationMinutes: 60 }).expect(200),
      ]);
      expect(["2030-01-05T12:30:00.000Z", "2030-01-05T13:00:00.000Z"]).toContain(scheduled.endTime);
      const subsequent = await slot(editableId, "2030-01-05T14:00:00Z");
      expect(subsequent.endTime).toBe("2030-01-05T15:00:00.000Z");
    },
    workflowTimeout,
  );
});
