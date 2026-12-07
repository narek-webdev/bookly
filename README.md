# Bookly

Bookly is an online booking management system for a single organization. The Picsart Academy project supports finding services, reserving appointments, and managing schedules and booking statuses through a web application and REST API.

Customers can browse services, request appointments, and manage bookings. Administrators can review booking statistics and manage services, availability, and booking statuses.

## Technology stack

| Layer          | Technologies                                                                                             |
| -------------- | -------------------------------------------------------------------------------------------------------- |
| Browser        | React 19, TypeScript, Vite, React Router, Tailwind CSS, Redux Toolkit, RTK Query, React Hook Form, Zod   |
| Server         | Node.js 24, Express 5, TypeScript, Prisma 7 with the PostgreSQL adapter, bcrypt, JWT, Helmet, Swagger UI |
| Infrastructure | Neon PostgreSQL, npm workspaces, Render Node.js Web Service                                              |
| Verification   | Vitest, Supertest, Testing Library, ESLint, Prettier                                                     |

## Screenshots

![Bookly home page showing featured services and the booking process](docs/screenshots/home.png)

![Bookly service catalog showing search and the three demonstration services](docs/screenshots/services.png)

## Local setup

Use Node.js 24.13 or later within Node.js 24 and npm 11.6.2 or later within npm 11. If you use nvm, run `nvm install` and `nvm use`.

1. Run `npm ci` at the repository root.
2. Copy `.env.example` to the root `.env`. Configure PostgreSQL and authentication using the tables below. Values exported by the shell take precedence over the root `.env`.
3. Run `npm run db:check` and `npm run db:migrate`. To create the initial administrator, set the administrator values and run `npm run db:seed`.
4. Run `npm run dev` and open the address configured in `APP_ORIGIN`. The example uses [Bookly in development](http://127.0.0.1:5173).

Vite proxies `/api` requests to Express. The application uses relative `/api/v1` requests. Express defaults to port 3000 and verifies its PostgreSQL connection before listening. The `GET /api/v1/health` response remains a process-liveness check.

Use a modern browser. Tailwind CSS 4 targets Chrome 111+, Safari 16.4+, and Firefox 128+. [Tailwind CSS browser compatibility](https://tailwindcss.com/docs/compatibility#browser-support)

## Using Bookly

| Access        | Routes and workflows                                                                                                                                                                                                   |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public        | `/`, `/services`, and `/services/:id` show the current catalog. Create an account at `/register` and sign in at `/login`.                                                                                              |
| Customer      | `/book/:serviceId` shows available times. A successful request starts as Pending and shows the captured booking price. In `/account/bookings`, filter history, open details, or cancel an eligible future appointment. |
| Administrator | `/admin` shows current booking statistics and recent bookings. Manage the catalog in `/admin/services`, availability in `/admin/slots`, and eligible booking transitions in `/admin/bookings`.                         |

Customers who sign in from a booking link return to that appointment flow. Administrators land on their dashboard. If another customer reserves a selected time first, Bookly clears the selection and refreshes the appointment times for that day.

### Frontend architecture

React Router renders public and administrator layouts and waits for the session before opening protected routes. Authentication uses the one-hour HttpOnly cookie and the current-user query. Successful logout clears the API cache and the in-memory booking draft. React Hook Form uses shared Zod contracts to validate form data before submission.

The Redux store uses one RTK Query API with feature-owned endpoints for authentication, services, slots, bookings, and the dashboard. Mutations invalidate affected lists, records, availability, and counts. The booking draft stores only the selected service ID, Yerevan calendar date, and slot ID.

Tailwind and shared CSS tokens define the responsive layouts, accessible form controls, dialogs, skeletons, status badges, and contained table scrolling. Lucide supplies icons. Dates and times display in Asia/Yerevan. The client converts local dates to UTC for queries with an inclusive lower bound and exclusive upper bound. Prices remain decimal strings in requests and use AMD formatting on screen.

Run `npm run test:client` for the focused frontend suite. It uses Testing Library and mocked HTTP responses. Run `npm run test` for the frontend suite and offline backend regression, and `npm run test:db` for the separate PostgreSQL suite. See the [Phase 6 and 7 verification report](docs/implementation.md#phase-6-and-7-verification) for browser coverage and deployment limits.

## Database configuration

| Variable                              | Use                                                                                 |
| ------------------------------------- | ----------------------------------------------------------------------------------- |
| `PORT`                                | Express port. Defaults to 3000.                                                     |
| `DATABASE_URL`                        | PostgreSQL runtime connection. Use the pooled connection on Neon.                   |
| `DIRECT_DATABASE_URL`                 | Direct connection to the same database and branch for migrations and seed commands. |
| `TEST_DATABASE_URL`                   | Direct connection to an isolated database named `bookly_test`.                      |
| `ADMIN_EMAIL`                         | Initial administrator email, normalized to lowercase.                               |
| `ADMIN_PASSWORD`                      | Initial administrator password, at least 8 characters and at most 72 UTF-8 bytes.   |
| `ADMIN_FIRST_NAME`, `ADMIN_LAST_NAME` | Initial administrator name.                                                         |

Put credentials in the ignored root `.env` or in the hosting platform’s secret configuration. Two local databases on one PostgreSQL instance are supported. Use distinct database names and keep the application and test credentials separate when possible.

### Existing Neon project

Run `neon login` and sign in with the account that owns the project. Run `neon me` to verify the CLI login. Bookly uses the existing `production` branch and its `neondb` database. The CLI stores local link metadata in the ignored `.neon` file.

In the Connect dialog for the `production` branch, copy the pooled connection into `DATABASE_URL` and the direct connection into `DIRECT_DATABASE_URL` in the root `.env`. Use the same role and database for both. Then run `npm run db:check` to query both endpoints, `npm run db:migrate` to apply pending migrations, and `npm run db:status` to verify migration status.

For hosted tests, Bookly uses the separate schema-only `bookly-test` branch and a dedicated `bookly_test` database owned by `bookly_test_owner`. Set `TEST_DATABASE_URL` to its direct connection. Bookly checks that the test endpoint differs from both runtime endpoints and requires the `bookly_test` database name. The Bookly project uses two branches on Neon Free. [Neon branching](https://neon.com/branching) · [Neon Free plan](https://neon.com/blog/neon-free-plan-1-gb-per-project)

The [Phase 2 verification report](docs/implementation.md#phase-2-final-verification-gate--december-6-2026) records the hosted migration, test, and seed results. Development and compiled production-mode startup both verify the database connection before listening. `GET /api/v1/health` reports process liveness. A database readiness endpoint is unimplemented.

### Schema and transactions

```mermaid
erDiagram
    USER ||--o{ BOOKING : makes
    SERVICE ||--o{ TIME_SLOT : offers
    TIME_SLOT ||--o{ BOOKING : keeps
```

PostgreSQL stores UUID identifiers, `TIMESTAMPTZ(3)` appointment timestamps, and `DECIMAL(10,2)` prices. Restricted foreign keys preserve booking history. The schema migration creates the models and indexes. The second migration adds four CHECK constraints, the partial unique index on pending and confirmed bookings, and the `btree_gist` exclusion constraint for overlapping active slots. Adjacent slots are allowed because the intervals are half-open. [Neon btree_gist support](https://neon.com/docs/extensions/btree_gist)

The persistent Node.js server uses Prisma 7 with `@prisma/adapter-pg` and the `pg` TCP driver. This keeps interactive transactions on a single checked-out connection. The runtime uses one Prisma client and closes it when Express shuts down. Prisma CLI migrations use the direct connection. Prisma and `pg` use certificate verification for Neon connections. [Prisma PostgreSQL drivers](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/database-drivers) · [Prisma 7 configuration](https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7)

The Unit of Work creates repositories backed by one interactive Prisma transaction at PostgreSQL `READ COMMITTED`. Repositories expose domain-facing values and format exact prices as decimal strings. Workflows that lock multiple records acquire the service before its slot and the booking after the slot. Booking creation checks eligibility and captures the price inside that transaction. A Node.js process can overlap asynchronous database calls, and other processes can submit queries at the same time. PostgreSQL constraints enforce correctness across those sessions even if requests race.

### Seeding

`npm run db:seed` creates the configured administrator with a bcrypt cost-12 password hash. Repeating it preserves the existing administrator’s credentials. An email that belongs to a customer is rejected. Bookly verified both runs on its Neon production database.

`npm run db:seed:demo` is a separate opt-in command. It creates three sample services with AMD prices and, on an empty schedule, nine slots per service over the next three UTC dates. It preserves existing rows on a same-UTC-date rerun and can add later slots as the window moves forward. It skips inactive services and existing slot collisions. The first hosted run created 27 available slots and the repeat created zero. Use this command when you want demo data in the database selected by `DIRECT_DATABASE_URL`.

## API documentation

Open [Swagger UI](http://127.0.0.1:5173/api/docs) or [the OpenAPI JSON](http://127.0.0.1:5173/api/docs/openapi.json) while running Vite. For a production build, use the same paths on the application's HTTPS origin. The OpenAPI document covers 22 business operations and health. Sign in on the same application origin or use the login operation in Swagger. The browser sends the session cookie and supplies the Origin header for subsequent same-origin mutations.

## Authentication

| Variable                                 | Purpose                                                                                                                                                                                                                                                    |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `JWT_SECRET`                             | Required by the running server. Generate a unique secret from at least 32 random bytes, for example with `openssl rand -hex 32`, and store it in the ignored `.env` or hosted secret settings.                                                             |
| `JWT_EXPIRES_IN`                         | Defaults to `1h`, the supported MVP lifetime. The login cookie uses the same one-hour duration.                                                                                                                                                            |
| `APP_ORIGIN`                             | Exact browser origin, including scheme and port when applicable. Development defaults to `http://127.0.0.1:5173`. Production requires an HTTPS origin. On Render public web services, `RENDER_EXTERNAL_URL` supplies the default. Omit the trailing slash. |
| `TRUST_PROXY_HOPS`                       | Defaults to `0` and uses the socket address, including requests through Vite. The Render Blueprint sets `1` for the immediate reverse proxy. Render rate limiting uses the edge-provided client IP.                                                        |
| `API_RATE_LIMIT`, `API_RATE_WINDOW_MS`   | Per-IP API budget. Defaults to 300 requests per 60,000 ms.                                                                                                                                                                                                 |
| `AUTH_RATE_LIMIT`, `AUTH_RATE_WINDOW_MS` | Shared per-IP registration and login budget. Defaults to 10 requests per 900,000 ms.                                                                                                                                                                       |
| `JSON_BODY_LIMIT_BYTES`                  | JSON payload budget on mutation routes. Defaults to 16,384 bytes.                                                                                                                                                                                          |

### Endpoints

All paths are relative to the app origin. Auth responses carry `Cache-Control: no-store`.

| Method and path              | Request                                                    | Success                                                                                                   |
| ---------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/auth/register` | JSON with `firstName`, `lastName`, `email`, and `password` | `201` with a `CUSTOMER` user. Sign in separately to start a session.                                      |
| `POST /api/v1/auth/login`    | JSON with `email` and `password`                           | `200` with the user and a `bookly_session` cookie.                                                        |
| `GET /api/v1/auth/me`        | Session cookie                                             | `200` with the current persisted user.                                                                    |
| `POST /api/v1/auth/logout`   | Trusted `Origin`, with or without a session cookie         | `204` with an empty body and an expired session cookie. A missing, invalid or expired cookie is accepted. |

Successful JSON responses contain only the public user fields.

```json
{
  "success": true,
  "data": {
    "id": "d5bfd74a-c823-4d7f-9b94-e7a709033166",
    "firstName": "Sample",
    "lastName": "Customer",
    "email": "customer@example.test",
    "role": "CUSTOMER",
    "createdAt": "2026-12-06T12:00:00.000Z",
    "updatedAt": "2026-12-06T12:00:00.000Z"
  }
}
```

Errors use a stable code and safe message, with optional field details. For example, registration rejects an empty name as follows.

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed.",
    "details": [
      { "field": "firstName", "message": "Too small: expected string to have >=1 characters" }
    ]
  }
}
```

| Code                     | HTTP status and meaning                                                                               |
| ------------------------ | ----------------------------------------------------------------------------------------------------- |
| `VALIDATION_ERROR`       | `400` invalid input, URL, or JSON, `413` oversized JSON, or `415` unsupported media type or encoding. |
| `INVALID_CREDENTIALS`    | `401` incorrect email or password.                                                                    |
| `UNAUTHORIZED`           | `401` missing or invalid session, including a deleted account.                                        |
| `FORBIDDEN`              | `403` authenticated account lacks the required role.                                                  |
| `CSRF_VALIDATION_FAILED` | `403` missing, null, or untrusted origin on a mutation.                                               |
| `EMAIL_ALREADY_EXISTS`   | `409` the normalized email is already registered.                                                     |
| `NOT_FOUND`              | `404` unknown API endpoint. Resource lookups can use `RESOURCE_NOT_FOUND`.                            |
| `RATE_LIMIT_EXCEEDED`    | `429` request budget exceeded. The response includes `Retry-After`.                                   |
| `INTERNAL_SERVER_ERROR`  | `500` unexpected failure.                                                                             |

### Request lifecycle

```mermaid
sequenceDiagram
    participant B as Browser
    participant H as Express
    participant A as AuthService
    participant P as PostgreSQL
    B->>H: POST /auth/login with Origin and JSON
    H->>H: Rate limit, verify Origin, validate JSON
    H->>A: Login with validated credentials
    A->>P: Find account by normalized email
    A->>A: Compare bcrypt hash and sign HS256 JWT
    A-->>H: Public user and signed token
    H-->>B: 200 public user and HttpOnly session cookie
    B->>H: GET /auth/me with session cookie
    H->>H: Verify JWT signature and claims
    H->>A: Load user by verified subject
    A->>P: Select current public fields and role
    H-->>B: 200 current user
    B->>H: POST /auth/logout with Origin
    H-->>B: 204 and expired session cookie
```

The composition root injects a Prisma user repository, a bcrypt password hashing strategy, and a JWT adapter into `AuthService`. The service owns registration and login rules. The repository handles persistence and translates PostgreSQL unique email violations, including races. The controller owns status codes, cookies and response serialization. This separates responsibilities and lets tests replace infrastructure through small interfaces. The bcrypt adapter shares cost 12 with the administrator seed and enforces the 72-byte UTF-8 limit. Login performs a cost-12 comparison for unknown accounts too.

The JWT adapter accepts HS256, issuer `bookly`, audience `bookly-api`, a UUID subject, a valid role, and consistent issue and expiration times. The authentication middleware reloads the account and attaches its public profile. The authorization middleware checks the role from that profile. Login sets a host-only HttpOnly `SameSite=Lax` cookie at path `/`, with `Secure` enabled in production. The token travels in the cookie and the JSON contains public user data.

The reusable origin guard applies to POST, PUT, PATCH, and DELETE. Every implemented mutation requires a trusted `Origin`. Clients and automated tests must send the exact `APP_ORIGIN` value. Registration, login, and scheduling POST and PATCH requests require `Content-Type: application/json`. The Vite proxy forwards the browser's origin, so open the frontend using the hostname configured in `APP_ORIGIN`. Cookie clearing leaves copied JWTs valid until their one-hour expiry unless the account is removed. Rate limits use in-memory counters, reset with the process, and need a shared store for multiple instances. OpenAPI and Swagger integration remain part of final QA.

Run `npm run test` for offline application and HTTP tests. Run `npm run test:db` with the isolated `TEST_DATABASE_URL` for PostgreSQL constraints, transaction checks, and hosted HTTP authentication, scheduling, and booking tests. The database suite guards its target and deletes its fixtures. See the [Phase 3 verification](docs/implementation.md#phase-3-verification--december-6-2026) for results.

## Services and time slots

All paths below are relative to `/api/v1`. Administrator requests use the session cookie and the persisted `ADMIN` role. Mutations also require the exact configured `Origin`.

| Method and path          | Access | Success response                  |
| ------------------------ | ------ | --------------------------------- |
| GET /services            | Public | 200, active services              |
| GET /services/:id        | Public | 200, active service               |
| GET /admin/services      | ADMIN  | 200, active and inactive services |
| POST /services           | ADMIN  | 201, created service              |
| PATCH /services/:id      | ADMIN  | 200, updated service              |
| DELETE /services/:id     | ADMIN  | 204, empty body                   |
| GET /services/:id/slots  | Public | 200, available slots              |
| GET /admin/slots         | ADMIN  | 200, paginated slots              |
| POST /services/:id/slots | ADMIN  | 201, created slot                 |
| PATCH /slots/:id         | ADMIN  | 200, updated slot                 |
| DELETE /slots/:id        | ADMIN  | 204, empty body                   |

### Service requests

```json
{
  "name": "Professional Haircut",
  "description": "Haircut and styling",
  "durationMinutes": 30,
  "price": "5000.00"
}
```

POST accepts the fields above and defaults to active. PATCH accepts any of these fields and `isActive`. Names and descriptions are trimmed and must contain 1–150 and 1–2,000 characters respectively. Duration is a whole number from 1 to 1,440 minutes. AMD prices are nonnegative decimal strings with up to eight integer and two fractional digits. Responses carry two fractional digits, a UUID, activity, and ISO 8601 creation and update timestamps. Lists sort by name, then ID.

DELETE deactivates the service. Repeating DELETE on an inactive service preserves its update timestamp. Use PATCH with `{"isActive":true}` to reactivate. A deactivated service and its availability return public 404s. Its slots and bookings remain accessible to the corresponding administrator workflows. Existing pending and confirmed bookings keep their status, and stored booking prices and slot intervals survive service edits.

### Slot requests and availability

```json
{
  "startTime": "2030-01-02T10:00:00+04:00"
}
```

POST takes the service ID from the route and computes the end time from the locked service duration. PATCH accepts `startTime` and/or `isActive`. A change to the start instant uses the current service duration. An activity-only change or an equivalent start instant preserves the stored interval. New and reactivated slots need a future start and an active service. Active bookings block rescheduling and deactivation. Any booking record blocks rescheduling. DELETE soft-deactivates an eligible slot.

Timestamps require an explicit UTC designator or offset and support millisecond precision. PostgreSQL stores absolute instants in `TIMESTAMPTZ`. API times use UTC, and the business display timezone is Asia/Yerevan. Slot overlaps and query ranges both use half-open bounds. Date queries include slots whose **start** is at or after `from` and before `to`, including slots that end beyond `to`. Supply both bounds with `from < to` and an elapsed span of at most 31 days. Use URL encoding for a positive offset in a query string.

Example for a public request with matching slots:

```http
GET /api/v1/services/7a6a7192-ad67-4b38-9d97-0e8bd517b72a/slots?from=2030-01-02T00%3A00%3A00%2B04%3A00&to=2030-01-03T00%3A00%3A00%2B04%3A00
```

```json
{
  "success": true,
  "data": [
    {
      "id": "ad0d7073-10e0-4a70-9d99-6c90f7e4eb82",
      "startTime": "2030-01-02T06:00:00.000Z",
      "endTime": "2030-01-02T06:30:00.000Z"
    }
  ]
}
```

Public availability requires an active service, an active slot, a future start, and zero pending or confirmed bookings. Results sort by start, then ID. Availability is informational and creates no reservation. Booking creation rechecks these conditions in its write transaction.

`GET /admin/slots` supports optional `serviceId`, paired `from` and `to`, and `isActive` and `isAvailable` (each `true` or `false`). `page` defaults to 1 and is capped at 10,000. `pageSize` defaults to 25 and is capped at 100. The response `data` contains `items`, `page`, `pageSize`, and `hasNextPage`. Items include service ID and name, interval, timestamps, activity, `isAvailable`, `hasActiveBooking`, and `hasBookingHistory`. The same start/ID order applies. Using offset pagination over a changing schedule can shift items between requests.

UUIDs, request bodies, and slot query parameters are validated. Unknown fields and empty patches return HTTP 400. The error envelope is `{"success":false,"error":{"code":"SLOT_OVERLAP","message":"An active slot for this service overlaps the requested interval."}}`. Invalid ranges return `INVALID_DATE_RANGE`, missing resources return `RESOURCE_NOT_FOUND`, and scheduling conflicts such as inactive service, past starts, active bookings, and booking history return HTTP 409 with a specific code.

### Scheduling architecture

Service and slot controllers validate input and delegate to constructor-injected application services. Repository interfaces live in the feature domains. The same Prisma adapters support reads on the managed client and mutations on a shared transaction client. Slot scheduling rules use an injected clock. Mutations lock resources in Service → TimeSlot → Booking access order. The slot lock synchronizes booking reads with booking writers that take those same locks. PostgreSQL's half-open exclusion constraint is authoritative and its SQLSTATE `23P01` maps to `SLOT_OVERLAP`. The isolated suite checks concurrent overlapping, adjacent, and service-change requests through HTTP. See the [Phase 4 verification log](docs/implementation.md#phase-4-verification).

## Bookings and administrator dashboard

All endpoints use the `/api/v1` prefix and the session cookie. Successful responses use `{"success":true,"data":…}`. Booking and dashboard responses use `Cache-Control: no-store`.

| Method | Path                         | Access         | Success                              |
| ------ | ---------------------------- | -------------- | ------------------------------------ |
| POST   | `/bookings`                  | Customer       | 201 with a pending booking           |
| GET    | `/bookings/me`               | Customer       | 200 with paginated booking history   |
| GET    | `/bookings/:id`              | Owner or admin | 200 with booking details             |
| PATCH  | `/bookings/:id/cancel`       | Owner or admin | 200 with the cancelled booking       |
| GET    | `/admin/bookings`            | Admin          | 200 with paginated bookings          |
| PATCH  | `/admin/bookings/:id/status` | Admin          | 200 with the updated booking         |
| GET    | `/admin/dashboard`           | Admin          | 200 with current database statistics |

Send the configured `Origin` on every write. For creation, send `Content-Type: application/json` and a body such as `{"slotId":"bcec786c-a200-4549-8529-baa83df83154"}`. The server takes ownership from the session, takes the service and current price from the locked database records, and sets the status to `PENDING`. The cancellation route takes the booking UUID in the path and needs no body. For an administrator status change, send JSON such as `{"status":"CONFIRMED"}`. The accepted targets are `CONFIRMED`, `CANCELLED`, and `COMPLETED`.

A booking response contains `id`, `status`, `priceAtBooking`, `service: { id, name }`, `slot: { id, startTime, endTime }`, `cancelledAt`, `createdAt`, and `updatedAt`. Prices are AMD decimal strings such as `"1234.56"`. Timestamps are ISO 8601 UTC strings. Administrator responses also contain `customer: { id, firstName, lastName, email }`.

List requests take `page` (default 1, maximum 10,000), `limit` (default 10, maximum 100), and an optional `status` filter. Both lists sort by creation time descending, then booking ID descending. For example, `GET /api/v1/bookings/me?page=1&limit=10&status=CANCELLED` returns a page in the existing shape, such as `{"success":true,"data":{"items":[],"page":1,"pageSize":10,"hasNextPage":false}}`. The admin list also takes an optional `serviceId` UUID and paired `from` and `to` timestamps with offsets. The bounds apply to appointment start time, with `from` inclusive and `to` exclusive, and can span at most 31 days. Request body schemas and list query schemas reject unknown fields.

Customers may cancel their own pending or confirmed bookings strictly before the appointment starts. Administrators may cancel pending or confirmed bookings at any time and may confirm pending bookings strictly before the start. At the exact start instant, confirmation and customer cancellation are rejected. Administrators may complete confirmed bookings at the exact end instant or later. Cancelled and completed bookings are terminal.

Cancellation preserves the booking row and records the cancellation instant. Availability again includes the slot if its service and slot are active, its start is in the future, and there is no active booking. Later service price changes preserve the captured price. Slots with booking history retain their appointment times.

The dashboard returns one count for each booking status and the number of active services. Missing status groups count as zero. The total is the sum of the four booking counts. For example, a database with three active services and no bookings returns the following.

```json
{
  "success": true,
  "data": {
    "totalBookings": 0,
    "pendingBookings": 0,
    "confirmedBookings": 0,
    "cancelledBookings": 0,
    "completedBookings": 0,
    "activeServices": 3
  }
}
```

| Status | Error codes and meaning                                                                                                                                                                                                                         |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 400    | `VALIDATION_ERROR` for invalid IDs, bodies, or filters. `INVALID_DATE_RANGE` for invalid bounds.                                                                                                                                                |
| 401    | `UNAUTHORIZED` for a missing or invalid session.                                                                                                                                                                                                |
| 403    | `FORBIDDEN` for an insufficient role. `CSRF_VALIDATION_FAILED` for an untrusted mutation origin.                                                                                                                                                |
| 404    | `RESOURCE_NOT_FOUND` for missing bookings or slots and attempts to access another customer's booking.                                                                                                                                           |
| 409    | `SERVICE_INACTIVE`, `SLOT_INACTIVE`, `SLOT_IN_PAST`, or `SLOT_ALREADY_BOOKED` for an ineligible slot. `INVALID_BOOKING_TRANSITION` or `BOOKING_TIME_RESTRICTION` for rejected changes. `CONCURRENT_MODIFICATION` for a database write conflict. |
| 413    | `VALIDATION_ERROR` for a JSON body above the configured limit.                                                                                                                                                                                  |
| 415    | `VALIDATION_ERROR` for an unsupported content type or body encoding on a JSON route.                                                                                                                                                            |
| 500    | `INTERNAL_SERVER_ERROR` for unexpected failures.                                                                                                                                                                                                |

For example, a competing request for an occupied slot receives `{"success":false,"error":{"code":"SLOT_ALREADY_BOOKED","message":"The slot already has an active booking."}}`. See the [Phase 5 verification log](docs/implementation.md#phase-5-verification) for the state diagram, transaction flow, and concurrency results.

## Commands

| Command                   | Purpose                                                                                   |
| ------------------------- | ----------------------------------------------------------------------------------------- |
| `npm ci`                  | Install the exact workspace dependency tree from the root lockfile                        |
| `npm run dev`             | Generate Prisma Client and watch all three workspaces                                     |
| `npm run typecheck`       | Check strict TypeScript across the workspaces                                             |
| `npm run lint`            | Lint the repository with ESLint                                                           |
| `npm run format:check`    | Check formatting with Prettier                                                            |
| `npm run test`            | Run offline backend and frontend tests, including HTTP and shared schema regressions      |
| `npm run test:db`         | Apply migrations and run integration and concurrency tests on the dedicated test database |
| `npm run db:generate`     | Generate the ESM Prisma Client                                                            |
| `npm run db:validate`     | Validate the Prisma schema                                                                |
| `npm run db:check`        | Query both the runtime and direct connections                                             |
| `npm run db:migrate`      | Apply committed migrations with `prisma migrate deploy`                                   |
| `npm run db:status`       | Check migration status on the direct connection                                           |
| `npm run db:migrate:test` | Apply committed migrations to the separate test database                                  |
| `npm run db:seed`         | Initialize the administrator                                                              |
| `npm run db:seed:demo`    | Add demonstration services and upcoming slots                                             |
| `npm run build`           | Compile the shared contracts, Express server, and React client                            |
| `npm run start`           | Start the compiled API and serve the compiled client                                      |

The database test command requires an explicit `TEST_DATABASE_URL`. It applies migrations to that connection and cleans up only fixtures it creates. The Phase 1 HTTP regression tests run without PostgreSQL through the Express app factory.

## Deploying to Render and Neon

The Blueprint in `render.yaml` defines one Free Node.js web service in Ohio, the region of the existing Neon database. Express listens on `0.0.0.0` and serves the compiled frontend. It uses the platform's `PORT`, serves React Router navigation requests, and keeps unknown API requests in the JSON API. Render terminates public TLS. [Render web services](https://render.com/docs/web-services) · [Blueprint reference](https://render.com/docs/blueprint-spec)

| Setting            | Value                                                                                                                                              |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build command      | `npm ci --include=dev && npm run build`                                                                                                            |
| Start command      | `npm run start`                                                                                                                                    |
| Health check       | `/api/v1/health`                                                                                                                                   |
| Node.js            | Pinned by `.nvmrc`                                                                                                                                 |
| `NODE_ENV`         | `production`, set by the Blueprint                                                                                                                 |
| `DATABASE_URL`     | Existing pooled Neon production connection, supplied in the Render dashboard                                                                       |
| `JWT_SECRET`       | New high-entropy production secret, supplied in the Render dashboard                                                                               |
| `JWT_EXPIRES_IN`   | `1h`, set by the Blueprint                                                                                                                         |
| `TRUST_PROXY_HOPS` | `1`, set by the Blueprint                                                                                                                          |
| `APP_ORIGIN`       | Optional override. Bookly defaults to Render's `RENDER_EXTERNAL_URL`. Set an override to the exact browser HTTPS origin, without a trailing slash. |

Render supplies `PORT`, `RENDER`, `RENDER_SERVICE_TYPE`, and `RENDER_EXTERNAL_URL`. The client displays Asia/Yerevan using its built-in timezone setting. Use `DIRECT_DATABASE_URL` in an authorized migration or seed shell. Keep `TEST_DATABASE_URL` and the `ADMIN_*` seed settings in their respective local workflows.

1. Commit the reviewed files and create an empty GitHub repository. Authenticate to GitHub and connect the actual URL from the repository's **Push an existing repository** instructions.

   ```sh
   git remote add origin 'REPLACE_WITH_YOUR_GITHUB_REPOSITORY_URL'
   git push --set-upstream origin "$(git branch --show-current)"
   ```

2. With the local production connections configured, run `npm run db:status`. If migrations are pending, run `npm run db:migrate` and recheck. The migration script runs `prisma migrate deploy`. The Free service build generates Prisma Client and compiles the shared package, server, and client. Migrations run separately from build and startup.
3. In the Render dashboard, choose **New → Blueprint**, connect the GitHub repository, and select the branch with `render.yaml`. Supply the pooled production connection and JWT secret in Render's environment editor. Verify the plan is Free and apply the Blueprint. The existing administrator and demo rows stay in Neon.
4. Open the actual Render HTTPS URL, then verify the health endpoint, Swagger UI, a nested page, the catalog and availability, administrator login and statistics, and logout. Check that unknown API paths return JSON 404. After verification, use the actual URL in the submission.

The immediate proxy setting supports Express's view of the original HTTPS scheme. On Render Free, rate limiting uses the validated edge-provided `CF-Connecting-IP` and falls back to the socket address when that header is unavailable or malformed. Render Free services cannot receive private-network requests. Origin validation still uses the configured exact browser origin. [Render edge header behavior](https://render.com/articles/host-pocketbase-on-render) · [Render private networking](https://render.com/docs/private-network)

### Known limitations

- Bookly is a single-organization scheduler. Payments, notifications, staff management and reporting beyond booking statistics are outside the MVP.
- Render Free can suspend the service after inactivity. Allow for the first request to take longer while it starts. Rate-limit counters are in memory for the single instance. [Render Free web service limits](https://render.com/docs/free)
- Demonstration slots age out. When a refresh is authorized, run `npm run db:seed:demo` with the intended direct connection and recheck public availability.
- The scoped Prisma override keeps the installed Effect package at `3.22.1`. Prisma CLI `7.10.1` still declares `effect@3.20.0` through `@prisma/config`. npm also reports a dependency-tree warning because the patched version is hoisted beside React Hook Form's optional Effect 4 resolver peer. Bookly uses only the Zod resolver. See the [Phase 8 verification log](docs/implementation.md#phase-8-verification--december-7-2026).

## Workspaces

- `apps/client` contains React, Vite, and Tailwind CSS.
- `apps/server` contains Express, Prisma, the HTTP tests, and database tests.
- `packages/shared` exports compiled ESM and TypeScript declarations for the API contracts.

See the [system architecture](docs/architecture.md), [project specification](docs/specification.md), [implementation checklist and verification log](docs/implementation.md), and [engineering guide](AGENTS.md).
