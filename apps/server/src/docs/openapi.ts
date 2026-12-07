import {
  API_PREFIX,
  HEALTH_PATH,
  bookingStatusSchema,
  createBookingSchema,
  createServiceSchema,
  createTimeSlotSchema,
  healthResponseSchema,
  idParamsSchema,
  loginSchema,
  registerSchema,
  updateBookingStatusSchema,
  updateServiceSchema,
  updateTimeSlotSchema,
  userRoleSchema,
  type AdminBookingDTO,
  type AdminTimeSlotDTO,
  type DashboardDTO,
  type ServiceDTO,
  type UserDTO,
} from "@bookly/shared";
import { z } from "zod";
import { SESSION_COOKIE } from "../modules/auth/presentation/AuthController.js";

function schema(contract: z.ZodType, io: "input" | "output" = "output") {
  const result = z.toJSONSchema(contract, { io });
  delete result.$schema;
  return result;
}

const uuid = idParamsSchema.shape.id;
const timestamp = z.iso.datetime().describe("UTC ISO 8601 timestamp, with a Z suffix.");
const money = z
  .string()
  .regex(/^\d{1,8}\.\d{2}$/)
  .describe("Exact AMD decimal string.");
const timestamps = { createdAt: timestamp, updatedAt: timestamp };
const person = z.object({
  id: uuid,
  firstName: z.string(),
  lastName: z.string(),
  email: z.email(),
});
const user = person.extend({ role: userRoleSchema, ...timestamps }) satisfies z.ZodType<UserDTO>;
const service = z.object({
  id: uuid,
  name: z.string(),
  description: z.string(),
  durationMinutes: z.int(),
  price: money,
  isActive: z.boolean(),
  ...timestamps,
}) satisfies z.ZodType<ServiceDTO>;

const availableSlot = z.object({ id: uuid, startTime: timestamp, endTime: timestamp });
const slot = availableSlot.extend({ serviceId: uuid, isActive: z.boolean(), ...timestamps });
const adminSlot = slot.extend({
  serviceName: z.string(),
  isAvailable: z.boolean(),
  hasActiveBooking: z.boolean(),
  hasBookingHistory: z.boolean(),
}) satisfies z.ZodType<AdminTimeSlotDTO>;

const booking = z.object({
  id: uuid,
  status: bookingStatusSchema,
  priceAtBooking: money,
  service: service.pick({ id: true, name: true }),
  slot: availableSlot,
  cancelledAt: timestamp.nullable(),
  ...timestamps,
});
const adminBooking = booking.extend({ customer: person }) satisfies z.ZodType<AdminBookingDTO>;
const count = z.int().nonnegative();
const dashboard = z.object({
  totalBookings: count,
  pendingBookings: count,
  confirmedBookings: count,
  cancelledBookings: count,
  completedBookings: count,
  activeServices: count,
}) satisfies z.ZodType<DashboardDTO>;

const page = (item: z.ZodType) =>
  z.object({ items: z.array(item), page: z.int(), pageSize: z.int(), hasNextPage: z.boolean() });

// The server normalizes email and checks bcrypt's byte limit with refinements.
const email = z.email().max(255).describe("Trimmed and lowercased before validation.");
const password = z.string().max(72);
const register = registerSchema.extend({
  email,
  password: password.min(8).describe("At least eight characters and at most 72 UTF-8 bytes."),
});
const login = loginSchema.extend({
  email,
  password: password.min(1).describe("Nonempty and at most 72 UTF-8 bytes."),
});

const error = z.object({
  success: z.literal(false),
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.array(z.object({ field: z.string(), message: z.string() })).optional(),
  }),
});
const json = (body: object) => ({ "application/json": { schema: body } });
const errorBody = json({ $ref: "#/components/schemas/ApiError" });
const success = (data: z.ZodType) => schema(z.object({ success: z.literal(true), data }));
const cookieHeader = (description: string) => ({
  "Set-Cookie": { description, schema: { type: "string" } },
});

type Access = "Public" | "Customer" | "Administrator" | "Authenticated";
type Method = "get" | "post" | "patch" | "delete";

function query(name: string, contract: z.ZodType, description: string, required = false) {
  return { name, in: "query", required, description, schema: schema(contract) };
}

const ranges = (required: boolean) => {
  const instant = z.iso.datetime({ offset: true }).describe("At most millisecond precision.");
  return [
    query("from", instant, "Inclusive lower bound on the slot start.", required),
    query("to", instant, "Exclusive upper bound on the slot start.", required),
  ];
};
const rangeRule = "Supply both bounds together, with from before to and a span of at most 31 days.";
const pageNumber = query("page", z.int().min(1).max(10_000).default(1), "One-based page number.");
const bookingFilters = [
  pageNumber,
  query("limit", z.int().min(1).max(100).default(10), "Maximum results per page."),
  query("status", bookingStatusSchema, "Filter by booking status."),
];
const serviceFilter = query("serviceId", uuid, "Filter by service UUID.");
const originParameter = {
  name: "Origin",
  in: "header",
  required: true,
  description:
    "Must exactly match the configured APP_ORIGIN. Same-origin browsers send it on mutations.",
  schema: { type: "string", format: "uri" },
};

const rule = {
  validation: "VALIDATION_ERROR. Invalid input or malformed JSON.",
  dateRange: "VALIDATION_ERROR or INVALID_DATE_RANGE.",
  missing: "RESOURCE_NOT_FOUND. Resource is missing or outside the caller's scope.",
  csrf: "CSRF_VALIDATION_FAILED. Origin missing or untrusted.",
  forbidden: "FORBIDDEN. The session role lacks access.",
  transition: "INVALID_BOOKING_TRANSITION, BOOKING_TIME_RESTRICTION, or CONCURRENT_MODIFICATION.",
  slotCreate: "SERVICE_INACTIVE, SLOT_IN_PAST, SLOT_OVERLAP, or CONCURRENT_MODIFICATION.",
  slotUpdate:
    "SLOT_IN_PAST, SLOT_OVERLAP, SLOT_HAS_BOOKINGS, SLOT_HAS_HISTORY, SERVICE_INACTIVE, or CONCURRENT_MODIFICATION.",
};

function operation(
  method: Method,
  path: string,
  options: {
    id: string;
    tag: string;
    access: Access;
    summary: string;
    description?: string;
    query?: ReturnType<typeof query>[];
    body?: z.ZodType;
    result?: z.ZodType;
    fullResult?: object;
    status?: 200 | 201 | 204;
    errors?: Partial<Record<400 | 401 | 404 | 409, string>>;
    headers?: ReturnType<typeof cookieHeader>;
  },
) {
  const mutation = method !== "get";
  const restricted = options.access !== "Public";
  const usesId = path.includes("{id}");
  const invalidInput = usesId || options.body || options.query;
  const status = options.status ?? 200;
  const errors = {
    ...(invalidInput && { 400: rule.validation }),
    ...(restricted && {
      401: "UNAUTHORIZED. Session missing, expired, invalid, or user unavailable.",
    }),
    ...((mutation || options.access === "Customer" || options.access === "Administrator") && {
      403: [
        ...(options.access === "Customer" || options.access === "Administrator"
          ? [rule.forbidden]
          : []),
        ...(mutation ? [rule.csrf] : []),
      ].join(" "),
    }),
    ...(usesId && { 404: rule.missing }),
    ...(options.body && {
      413: "VALIDATION_ERROR. Request exceeds the configured JSON body limit (16 KiB by default).",
      415: "VALIDATION_ERROR. Expected application/json with supported character encoding and no compression.",
    }),
    429: "RATE_LIMIT_EXCEEDED. Retry after the rate limit window resets.",
    500: "INTERNAL_SERVER_ERROR. Unexpected server error.",
    ...options.errors,
  };
  const parameters = [
    ...(usesId ? [{ name: "id", in: "path", required: true, schema: schema(uuid) }] : []),
    ...(options.query ?? []),
    ...(mutation ? [{ $ref: "#/components/parameters/TrustedOrigin" }] : []),
  ];
  return {
    method,
    path,
    definition: {
      operationId: options.id,
      tags: [options.tag],
      summary: options.summary,
      description: `Access: **${options.access}**.${options.description ? ` ${options.description}` : ""}`,
      security: restricted ? [{ sessionCookie: [] }] : [],
      ...(parameters.length && { parameters }),
      ...(options.body && {
        requestBody: { required: true, content: json(schema(options.body, "input")) },
      }),
      responses: {
        [status]: {
          description: status === 204 ? "No content." : status === 201 ? "Created." : "Success.",
          ...(options.headers && { headers: options.headers }),
          ...(options.result && { content: json(success(options.result)) }),
          ...(options.fullResult && { content: json(options.fullResult) }),
        },
        ...Object.fromEntries(
          Object.entries(errors).map(([code, description]) => [
            code,
            { description, content: errorBody },
          ]),
        ),
      },
    },
  };
}

const operations = [
  operation("get", "/health", {
    id: "getHealth",
    tag: "Health",
    access: "Public",
    summary: "Check process liveness",
    description:
      "The process checks PostgreSQL before listening. This endpoint performs no per-request database probe.",
    fullResult: schema(healthResponseSchema),
  }),
  operation("post", "/auth/register", {
    id: "register",
    tag: "Authentication",
    access: "Public",
    summary: "Create a customer account",
    description: "Always assigns CUSTOMER. Sign in separately to establish a session.",
    body: register,
    status: 201,
    result: user,
    errors: { 409: "EMAIL_ALREADY_EXISTS." },
  }),
  operation("post", "/auth/login", {
    id: "login",
    tag: "Authentication",
    access: "Public",
    summary: "Sign in",
    body: login,
    result: user,
    errors: { 401: "INVALID_CREDENTIALS." },
    headers: cookieHeader(
      "Host-only bookly_session JWT. HttpOnly, SameSite=Lax, Path=/, Max-Age=3600, and Secure in production.",
    ),
  }),
  operation("post", "/auth/logout", {
    id: "logout",
    tag: "Authentication",
    access: "Public",
    summary: "Clear the browser session",
    description:
      "The browser removes the cookie. An already issued token expires according to its original lifetime.",
    status: 204,
    headers: cookieHeader("Expires the cookie using the same name, path, and cookie settings."),
  }),
  operation("get", "/auth/me", {
    id: "getCurrentUser",
    tag: "Authentication",
    access: "Authenticated",
    summary: "Read the current user",
    description: "Returns the current database role.",
    result: user,
  }),
  operation("get", "/services", {
    id: "listServices",
    tag: "Services",
    access: "Public",
    summary: "List active services",
    description: "Unpaginated.",
    result: z.array(service),
  }),
  operation("get", "/services/{id}", {
    id: "getService",
    tag: "Services",
    access: "Public",
    summary: "Read an active service",
    result: service,
  }),
  operation("get", "/admin/services", {
    id: "listAdminServices",
    tag: "Services",
    access: "Administrator",
    summary: "List all services",
    description: "Unpaginated and includes inactive services.",
    result: z.array(service),
  }),
  operation("post", "/services", {
    id: "createService",
    tag: "Services",
    access: "Administrator",
    summary: "Create an active service",
    description:
      "Names and descriptions are trimmed. Supply a nonnegative AMD decimal string, with up to eight integer digits and two fractional digits.",
    body: createServiceSchema,
    status: 201,
    result: service,
  }),
  operation("patch", "/services/{id}", {
    id: "updateService",
    tag: "Services",
    access: "Administrator",
    summary: "Update or reactivate a service",
    description:
      "Supply at least one field. A duration change leaves existing slot intervals intact.",
    body: updateServiceSchema,
    result: service,
    errors: { 409: "CONCURRENT_MODIFICATION." },
  }),
  operation("delete", "/services/{id}", {
    id: "deactivateService",
    tag: "Services",
    access: "Administrator",
    summary: "Deactivate a service",
    description:
      "Hides the service from the public and prevents new bookings. Existing slots and bookings are retained.",
    status: 204,
    errors: { 409: "CONCURRENT_MODIFICATION." },
  }),
  operation("get", "/services/{id}/slots", {
    id: "listAvailableSlots",
    tag: "Slots",
    access: "Public",
    summary: "List bookable slots for an active service",
    description: `${rangeRule} Returns active, strictly future slots without a pending or confirmed booking, ordered by start time.`,
    query: ranges(true),
    result: z.array(availableSlot),
    errors: { 400: rule.dateRange },
  }),
  operation("get", "/admin/slots", {
    id: "listAdminSlots",
    tag: "Slots",
    access: "Administrator",
    summary: "List and filter slots",
    description: `Date filtering is optional. ${rangeRule} Results are ordered by start time.`,
    query: [
      pageNumber,
      query("pageSize", z.int().min(1).max(100).default(25), "Maximum results per page."),
      ...ranges(false),
      serviceFilter,
      query("isActive", z.boolean(), "Filter by the slot's active flag."),
      query("isAvailable", z.boolean(), "Filter by computed bookability."),
    ],
    result: page(adminSlot),
    errors: { 400: rule.dateRange },
  }),
  operation("post", "/services/{id}/slots", {
    id: "createSlot",
    tag: "Slots",
    access: "Administrator",
    summary: "Create an active time slot",
    description:
      "The parent service must be active and the start strictly in the future. Send an ISO 8601 timestamp with an offset and up to millisecond precision. The server derives the end from the current service duration. Active intervals for the same service cannot overlap. Adjacent intervals are allowed.",
    body: createTimeSlotSchema,
    status: 201,
    result: slot,
    errors: { 409: rule.slotCreate },
  }),
  operation("patch", "/slots/{id}", {
    id: "updateSlot",
    tag: "Slots",
    access: "Administrator",
    summary: "Reschedule a slot or change its activity",
    description:
      "Supply at least one field. Rescheduling requires a future start with an explicit offset and up to millisecond precision, recalculates the end, and requires no booking history. Reactivation requires an active service and future start. Active bookings block deactivation and rescheduling. Active intervals for the same service cannot overlap.",
    body: updateTimeSlotSchema,
    result: slot,
    errors: { 409: rule.slotUpdate },
  }),
  operation("delete", "/slots/{id}", {
    id: "deactivateSlot",
    tag: "Slots",
    access: "Administrator",
    summary: "Deactivate a slot",
    description:
      "Retains the slot and blocks deactivation while a pending or confirmed booking exists.",
    status: 204,
    errors: { 409: "SLOT_HAS_BOOKINGS or CONCURRENT_MODIFICATION." },
  }),
  operation("post", "/bookings", {
    id: "createBooking",
    tag: "Bookings",
    access: "Customer",
    summary: "Book an available slot",
    description:
      "Creates a PENDING booking and captures the current service price atomically. The slot and service must be active, the start must be in the future, and the slot must have no active booking.",
    body: createBookingSchema,
    status: 201,
    result: booking,
    errors: {
      404: rule.missing,
      409: "SERVICE_INACTIVE, SLOT_INACTIVE, SLOT_IN_PAST, SLOT_ALREADY_BOOKED, or CONCURRENT_MODIFICATION.",
    },
  }),
  operation("get", "/bookings/me", {
    id: "listMyBookings",
    tag: "Bookings",
    access: "Customer",
    summary: "List your booking history",
    description: "Ordered by most recently created.",
    query: bookingFilters,
    result: page(booking),
  }),
  operation("get", "/bookings/{id}", {
    id: "getBooking",
    tag: "Bookings",
    access: "Authenticated",
    summary: "Read a booking",
    description:
      "Customers can read their own bookings. Administrators can read any booking and receive customer details.",
    result: z.union([adminBooking, booking]),
  }),
  operation("patch", "/bookings/{id}/cancel", {
    id: "cancelBooking",
    tag: "Bookings",
    access: "Authenticated",
    summary: "Cancel a pending or confirmed booking",
    description:
      "Customers can cancel their own booking strictly before the start. Administrators can cancel any eligible booking regardless of time and receive customer details. Cancellation records the time.",
    result: z.union([adminBooking, booking]),
    errors: { 409: rule.transition },
  }),
  operation("get", "/admin/bookings", {
    id: "listAdminBookings",
    tag: "Bookings",
    access: "Administrator",
    summary: "List bookings with customer information",
    description: `Ordered by most recently created. Date filtering is optional. ${rangeRule}`,
    query: [...bookingFilters, serviceFilter, ...ranges(false)],
    result: page(adminBooking),
    errors: { 400: rule.dateRange },
  }),
  operation("patch", "/admin/bookings/{id}/status", {
    id: "updateBookingStatus",
    tag: "Bookings",
    access: "Administrator",
    summary: "Transition a booking",
    description:
      "Confirm PENDING strictly before the start. Cancel PENDING or CONFIRMED at any time. Complete CONFIRMED at or after the end. CANCELLED and COMPLETED are terminal.",
    body: updateBookingStatusSchema,
    result: adminBooking,
    errors: { 409: rule.transition },
  }),
  operation("get", "/admin/dashboard", {
    id: "getDashboard",
    tag: "Dashboard",
    access: "Administrator",
    summary: "Read booking statistics",
    description: "Counts all bookings, each booking status, and active services.",
    result: dashboard,
  }),
];

const paths: Record<
  string,
  Partial<Record<Method, (typeof operations)[number]["definition"]>>
> = {};
for (const { method, path, definition } of operations) {
  (paths[path === "/health" ? HEALTH_PATH : `${API_PREFIX}${path}`] ??= {})[method] = definition;
}

export function createOpenApi(origin?: string) {
  return {
    openapi: "3.1.0",
    info: {
      title: "Bookly API",
      version: "1.0.0",
      description:
        "All timestamp responses use UTC. Prices are exact AMD decimal strings. Paginated results include items, page, pageSize, and hasNextPage. Sign in using POST /api/v1/auth/login or the same-origin Bookly login page. Swagger UI uses the browser's HttpOnly cookie automatically. With a same-origin deployment, the browser sends the configured Origin on mutations. External HTTP clients must send the exact APP_ORIGIN and preserve the cookie themselves.",
    },
    servers: [{ url: "/" }],
    components: {
      schemas: { ApiError: schema(error) },
      parameters: {
        TrustedOrigin: {
          ...originParameter,
          schema: { ...originParameter.schema, ...(origin && { default: origin }) },
        },
      },
      securitySchemes: {
        sessionCookie: {
          type: "apiKey",
          in: "cookie",
          name: SESSION_COOKIE,
          description:
            "Browser-managed HttpOnly JWT, valid for one hour. Swagger UI cannot set the Cookie header directly. Sign in and use the session established by the browser.",
        },
      },
    },
    paths,
  };
}
