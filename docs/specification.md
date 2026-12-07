# Bookly — Full-Stack Online Booking Management System

## 1. Project Overview

You are acting as a senior full-stack software engineer, software architect, database engineer, and security-conscious developer.

We are building a complete, production-oriented, full-stack web application called **Bookly — Online Booking Management System**.

This project is being developed as a final practical assignment for a Node.js backend engineering course at Picsart Academy.

The primary objective is not simply to create a working CRUD application. The project must demonstrate a strong understanding of:

- Node.js backend development
- TypeScript
- Object-Oriented Programming
- SOLID principles
- Software architecture
- Design patterns
- REST API design
- Relational database design
- Authentication and authorization
- Database transactions and concurrency
- Frontend state management
- Software testing
- Application security
- Production deployment

The application must be fully functional, publicly accessible, responsive, maintainable, and deployable using free-tier hosting services.

The project deadline is December 7, 2026. Prioritize a complete, working MVP over unnecessary architectural complexity.

Do not implement placeholder functionality, fake API responses, mock production data, unfinished core features, or buttons that do not perform their intended actions.

---

## 2. Product Description

Bookly is an online appointment and service booking platform designed for a single organization.

Customers can browse available services, select appointment dates and times, create bookings, view their booking history, and cancel appointments.

Administrators can manage services, available time slots, customer bookings, booking statuses, and dashboard statistics.

For the MVP, each service represents an independently bookable resource.

The application can be demonstrated using a beauty salon or appointment-based service business, with services such as:

- Professional Haircut
- Beard Styling
- Hair Coloring
- Hair Consultation
- Facial Treatment
- Professional Styling

However, the underlying architecture must remain generic and must not be tightly coupled to the beauty industry.

The default currency is AMD.

The default business timezone is Asia/Yerevan.

Store all appointment timestamps as absolute UTC timestamps and display them appropriately in the business timezone.

---

## 3. Mandatory Technology Stack

### Frontend

- React
- Vite
- TypeScript
- TypeScript strict mode
- Redux Toolkit
- RTK Query
- React Router
- Tailwind CSS
- React Hook Form
- Zod
- React Hook Form Resolvers
- Lucide React icons

### Backend

- Node.js
- Express.js
- TypeScript
- TypeScript strict mode
- ECMAScript Modules (ESM)
- Prisma ORM
- PostgreSQL
- Zod
- bcrypt
- JSON Web Tokens (JWT)
- cookie-parser
- Helmet
- Express Rate Limit

Prefer Express 5 and a supported Node.js LTS release. Inspect the installed Node.js version before choosing dependency versions.

### Architecture

- Modular Monolith
- Modular Layered Architecture
- Selected Clean Architecture principles
- Object-Oriented Programming
- SOLID principles
- Constructor Dependency Injection
- Repository Pattern
- Strategy Pattern
- Adapter Pattern
- Factory Pattern where appropriate
- Unit of Work Pattern
- Domain State Machine
- Composition over Inheritance

### Testing

- Vitest
- Supertest
- Unit tests
- Integration tests
- Database concurrency tests

### Development Tools

- npm
- npm workspaces
- Git
- GitHub
- ESLint
- Prettier
- tsx for backend development
- TypeScript compiler or a compatible production build tool

### Deployment

Preferred architecture:

- Render Free Web Service for serving both the backend and the production frontend build.
- Neon PostgreSQL Free Tier for the database.
- GitHub for version control and deployment integration.

The application must not require paid infrastructure for its MVP.

Verify current free-tier requirements, supported runtimes, and deployment configuration before deployment. Do not assume that historical pricing or limits are still valid.

---

## 4. Monorepo Architecture

Use npm workspaces to organize the entire project into a single repository.

The target root structure is:

```text
bookly/
├── apps/
│   ├── client/
│   └── server/
├── packages/
│   └── shared/
├── package.json
├── package-lock.json
├── tsconfig.base.json
├── .gitignore
├── .prettierrc
├── .env.example
├── eslint.config.js
├── render.yaml
└── README.md
```

Workspace package names:

- @bookly/client
- @bookly/server
- @bookly/shared

Requirements:

- Use a single root package-lock.json.
- Configure npm workspaces correctly.
- Keep the root package private.
- Use consistent dependency versions.
- Configure shared TypeScript settings.
- Enable TypeScript strict mode.
- Avoid unnecessary path aliases that work in development but fail in production.
- Ensure that ESM imports, package exports, and compiled output work correctly in Node.js.
- Ensure that the shared package can be consumed by both applications.
- Build the shared package before dependent applications when necessary.
- Provide root scripts for development, building, testing, linting, type checking, database migration, and production startup.
- Ensure a fresh clone can be installed and built successfully.

Expected root commands should include:

```bash
npm install
npm run dev
npm run build
npm run start
npm run test
npm run lint
npm run typecheck
npm run db:migrate
npm run db:seed
```

Implement these scripts properly rather than merely documenting them.

---

## 5. System Actors

The system has three actors.

### Guest

A guest is an unauthenticated visitor.

A guest can:

- Visit the home page.
- Browse active services.
- View service details.
- View available appointment time slots.
- Register an account.
- Log in.

Guest is not a stored database role.

### Customer

An authenticated customer can:

- Browse active services.
- View service details.
- Select an appointment date.
- Select an available time slot.
- Create a booking.
- View their own bookings.
- View their own booking details.
- Cancel their own eligible bookings.
- Log out.

A customer cannot access administrator functionality or other customers' private information.

### Administrator

An administrator can:

- Access the administrator dashboard.
- View booking statistics.
- Create services.
- Edit services.
- Activate and deactivate services.
- Create appointment time slots.
- Edit eligible time slots.
- Activate and deactivate eligible time slots.
- View all customer bookings.
- Filter bookings by status.
- Confirm pending bookings.
- Cancel eligible bookings.
- Complete confirmed bookings.
- View the customer information associated with bookings.
- Log out.

Administrators cannot be created through public registration.

Create the initial administrator through a secure and idempotent database seed script.

---

## 6. Business Rules

### 6.1 User Rules

- User email addresses must be unique.
- Normalize emails by trimming whitespace and converting them to lowercase.
- First name and last name are required.
- Passwords must contain at least 8 characters.
- Define a reasonable maximum password length compatible with bcrypt's byte limitations.
- Never store plaintext passwords.
- Hash passwords securely using bcrypt.
- All publicly registered accounts receive the CUSTOMER role.
- Public registration must never accept an administrator role.
- Users cannot modify their own role.
- Password hashes must never appear in API responses.
- Authentication error messages must not unnecessarily reveal whether an account exists.
- Administrator credentials must come from environment variables.

### 6.2 Service Rules

- Only administrators can create or modify services.
- Service names are required.
- Descriptions are required.
- Duration must be a positive integer representing minutes.
- Price must be non-negative.
- Monetary values must be represented accurately.
- Inactive services cannot accept new bookings.
- Historical bookings must remain accessible after a service is deactivated.
- Services must not be physically deleted through the application.
- Service deletion endpoints implement soft deactivation.
- Reactivating a service is allowed.
- Existing time slots preserve their original start and end timestamps when service duration changes.
- New time slots use the service duration available at creation time.

### 6.3 Time Slot Rules

- Every time slot belongs to exactly one service.
- Start time must precede end time.
- New time slots must be scheduled in the future.
- The backend calculates end time from the service duration.
- Never trust a client-provided end time during slot creation.
- Active time slots belonging to the same service must not overlap.
- Adjacent intervals are allowed.
- Inactive time slots cannot be booked.
- Slots belonging to inactive services cannot be booked.
- Past slots cannot be booked.
- A slot with a pending or confirmed booking cannot be rescheduled or deactivated directly.
- A slot with historical bookings should not be rescheduled in a way that changes booking history. Create a new slot instead.
- Slot deactivation must preserve historical data.
- Use half-open time intervals: [startTime, endTime).
- Store timestamps using PostgreSQL TIMESTAMPTZ.
- Display timestamps using the configured business timezone.

Do not introduce an isBooked database column.

Slot availability must be calculated using the actual booking records.

### 6.4 Booking Rules

- Only authenticated customers can create bookings.
- A booking must reference an existing time slot.
- A booking cannot be created for a past slot.
- A booking cannot be created for an inactive slot or inactive service.
- A slot can have at most one active booking at any given time.
- PENDING and CONFIRMED are active booking statuses.
- All newly created bookings start with PENDING status.
- Customers can only access and cancel their own bookings.
- Customers can cancel eligible bookings only before the appointment begins.
- Administrators can confirm pending bookings before the appointment begins.
- Administrators can cancel pending or confirmed bookings.
- Administrators may cancel expired pending bookings to resolve unattended requests.
- Confirmed bookings can be completed only after the appointment end time.
- Cancelled bookings cannot be reactivated.
- Completed bookings cannot be modified to another status.
- Cancelling a booking makes the slot available again only if the slot is active, its service is active, and its start time is still in the future.
- Booking records must never be physically deleted through the application.
- Store the service price at booking creation time.
- Future service price changes must not modify historical booking prices.
- The client cannot specify booking ownership, initial booking status, or booking price.

Prevent mass-assignment vulnerabilities by explicitly selecting accepted input properties.

---

## 7. Booking State Machine

Implement the following booking statuses:

```typescript
enum BookingStatus {
  PENDING = "PENDING",
  CONFIRMED = "CONFIRMED",
  CANCELLED = "CANCELLED",
  COMPLETED = "COMPLETED",
}
```

Allowed transitions:

```text
PENDING
├── CONFIRMED
└── CANCELLED

CONFIRMED
├── COMPLETED
└── CANCELLED

CANCELLED
└── No further transitions

COMPLETED
└── No further transitions
```

Implement booking state transitions inside an encapsulated Booking domain entity.

The domain entity should expose methods such as:

```typescript
class Booking {
  confirm(now: Date): void;
  cancel(now: Date, actorRole: UserRole): void;
  complete(now: Date): void;
  getStatus(): BookingStatus;
}
```

Do not expose unrestricted public setters for booking status.

The entity must enforce valid state transitions and applicable temporal rules.

Pass the current time explicitly or use an injectable clock abstraction to ensure deterministic unit testing.

Authorization and booking ownership checks belong in the application layer.

The domain entity must not depend on:

- Express
- Prisma
- PostgreSQL
- HTTP request objects
- HTTP response objects
- JWT
- React
- Redux

Persist state transitions safely using row locking or conditional updates inside transactions, preventing lost updates during concurrent cancellation and confirmation requests.

---

## 8. Database Architecture

Use PostgreSQL as the relational database and Prisma as the ORM.

The database contains four core entities:

- User
- Service
- TimeSlot
- Booking

### Relationships

```text
User     1 ───── N Booking

Service  1 ───── N TimeSlot

TimeSlot 1 ───── N Booking
```

A slot can have multiple historical bookings, but at most one active booking.

Use UUID primary keys.

Use camelCase for TypeScript properties.

Use snake_case for PostgreSQL columns and table names.

Use Prisma @map and @@map where necessary.

Use RESTRICT for foreign-key deletion behavior to preserve historical records.

### Prisma Data Model

Use the following schema as the required logical database design.

Adapt generator and datasource configuration to the installed Prisma version without changing the intended domain model.

```prisma
enum UserRole {
  CUSTOMER
  ADMIN
}

enum BookingStatus {
  PENDING
  CONFIRMED
  CANCELLED
  COMPLETED
}

model User {
  id           String   @id @default(uuid()) @db.Uuid
  firstName    String   @map("first_name") @db.VarChar(100)
  lastName     String   @map("last_name") @db.VarChar(100)
  email        String   @unique @db.VarChar(255)
  passwordHash String   @map("password_hash")
  role         UserRole @default(CUSTOMER)

  bookings Booking[]

  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(3)

  @@map("users")
}

model Service {
  id              String  @id @default(uuid()) @db.Uuid
  name            String  @db.VarChar(150)
  description     String
  durationMinutes Int     @map("duration_minutes")
  price           Decimal @db.Decimal(10, 2)
  isActive        Boolean @default(true) @map("is_active")

  slots TimeSlot[]

  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(3)

  @@map("services")
}

model TimeSlot {
  id        String   @id @default(uuid()) @db.Uuid
  serviceId String   @map("service_id") @db.Uuid
  startTime DateTime @map("start_time") @db.Timestamptz(3)
  endTime   DateTime @map("end_time") @db.Timestamptz(3)
  isActive  Boolean  @default(true) @map("is_active")

  service  Service   @relation(fields: [serviceId], references: [id], onDelete: Restrict)
  bookings Booking[]

  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(3)

  @@index([serviceId, startTime])
  @@map("time_slots")
}

model Booking {
  id             String        @id @default(uuid()) @db.Uuid
  userId         String        @map("user_id") @db.Uuid
  slotId         String        @map("slot_id") @db.Uuid
  status         BookingStatus @default(PENDING)
  priceAtBooking Decimal       @map("price_at_booking") @db.Decimal(10, 2)
  cancelledAt    DateTime?     @map("cancelled_at") @db.Timestamptz(3)

  user User     @relation(fields: [userId], references: [id], onDelete: Restrict)
  slot TimeSlot @relation(fields: [slotId], references: [id], onDelete: Restrict)

  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
  updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(3)

  @@index([userId, createdAt])
  @@index([status, createdAt])
  @@index([slotId])
  @@map("bookings")
}
```

### Monetary Values

Use PostgreSQL DECIMAL rather than FLOAT for monetary values.

Return prices through API DTOs as decimal strings.

Never perform financial calculations using imprecise JavaScript floating-point arithmetic when exact decimal arithmetic is required.

---

## 9. Database Constraints and Concurrency

Database integrity is a critical project requirement.

Do not rely exclusively on application-level validation.

Implement PostgreSQL CHECK constraints through Prisma migrations:

```sql
ALTER TABLE services
ADD CONSTRAINT valid_service_duration
CHECK (duration_minutes > 0);

ALTER TABLE services
ADD CONSTRAINT valid_service_price
CHECK (price >= 0);

ALTER TABLE time_slots
ADD CONSTRAINT valid_slot_time
CHECK (end_time > start_time);

ALTER TABLE bookings
ADD CONSTRAINT valid_booking_price
CHECK (price_at_booking >= 0);
```

### Double Booking Prevention

The system must prevent double bookings even if multiple users send concurrent requests or multiple backend instances are running.

Implement a partial unique index:

```sql
CREATE UNIQUE INDEX unique_active_booking
ON bookings (slot_id)
WHERE status IN ('PENDING', 'CONFIRMED');
```

Do not replace this database guarantee with a simple check-then-insert operation.

When two customers attempt to book the same slot concurrently:

- Exactly one request must succeed.
- The other request must receive HTTP 409 Conflict.
- The database must contain exactly one active booking for that slot.

Translate the relevant database constraint violation into the domain error:

```text
SLOT_ALREADY_BOOKED
```

Do not expose raw SQL or Prisma error details to clients.

### Overlapping Time Slots

Prevent overlapping active time slots for the same service at the database level.

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE time_slots
ADD CONSTRAINT no_overlapping_slots
EXCLUDE USING gist (
    service_id WITH =,
    tstzrange(start_time, end_time, '[)') WITH &&
)
WHERE (is_active = true);
```

Ensure compatibility with the deployed PostgreSQL provider.

If the chosen provider does not support the extension, implement and test an alternative database-backed concurrency-safe strategy. Document the deviation explicitly.

### Transaction Strategy

Use the Unit of Work pattern to coordinate operations across repositories.

Booking creation must occur within one transaction:

1. Lock or otherwise safely synchronize access to the relevant service and time slot.
2. Verify that the service exists and is active.
3. Verify that the slot exists and is active.
4. Verify that the slot is in the future.
5. Verify booking availability.
6. Read the service's current price.
7. Create the booking with PENDING status.
8. Commit the transaction.

On failure, roll back the transaction.

Use a consistent locking order across operations to reduce deadlock risk.

Service deactivation, slot modification, booking creation, and booking state transitions must cooperate with the concurrency strategy.

Use parameterized SQL if raw SQL is required.

Handle transaction failures and serialization conflicts appropriately.

Document the selected isolation and locking strategy in the README.

---

## 10. Backend Architecture

Implement a Modular Layered Architecture inspired by Clean Architecture.

The major layers are:

### Presentation Layer

Responsibilities:

- Express routes.
- HTTP controllers.
- Request validation.
- Authentication middleware.
- Authorization middleware.
- HTTP response formatting.

### Application Layer

Responsibilities:

- Application use cases.
- Business workflow orchestration.
- Dependency coordination.
- Transaction boundaries.
- Authorization and ownership checks.
- DTO mapping.

### Domain Layer

Responsibilities:

- Domain entities.
- Domain-specific business rules.
- Valid state transitions.
- Repository contracts.
- Domain errors.

### Infrastructure Layer

Responsibilities:

- Prisma repositories.
- PostgreSQL persistence.
- Password hashing implementation.
- JWT implementation.
- Transaction implementation.
- External technology adapters.

Source-code dependencies must point toward the application and domain abstractions rather than toward concrete infrastructure.

The domain layer must remain independent of infrastructure and HTTP frameworks.

### Backend Modules

Implement these modules:

```text
AuthModule
UserModule
ServiceModule
SlotModule
BookingModule
DashboardModule
```

Avoid circular module dependencies.

---

## 11. Backend Folder Structure

Use the following structure as the architectural target.

Create files and directories when they have a real responsibility. Do not create unnecessary empty files merely to satisfy the tree.

```text
apps/server/
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── src/
│   ├── config/
│   │   ├── env.ts
│   │   └── database.ts
│   ├── core/
│   │   ├── errors/
│   │   ├── interfaces/
│   │   │   ├── IPasswordHasher.ts
│   │   │   ├── ITokenService.ts
│   │   │   └── IUnitOfWork.ts
│   │   └── types/
│   │       └── express.d.ts
│   ├── infrastructure/
│   │   ├── database/
│   │   │   └── PrismaUnitOfWork.ts
│   │   └── security/
│   │       ├── BcryptPasswordHasher.ts
│   │       └── JwtTokenService.ts
│   ├── modules/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── services/
│   │   ├── slots/
│   │   ├── bookings/
│   │   │   ├── domain/
│   │   │   │   ├── Booking.ts
│   │   │   │   └── IBookingRepository.ts
│   │   │   ├── application/
│   │   │   │   └── BookingService.ts
│   │   │   ├── infrastructure/
│   │   │   │   └── PrismaBookingRepository.ts
│   │   │   ├── presentation/
│   │   │   │   ├── BookingController.ts
│   │   │   │   ├── booking.routes.ts
│   │   │   │   └── booking.validation.ts
│   │   │   └── booking.module.ts
│   │   └── dashboard/
│   ├── middlewares/
│   │   ├── authenticate.ts
│   │   ├── authorize.ts
│   │   ├── validate.ts
│   │   ├── csrf.ts
│   │   ├── errorHandler.ts
│   │   └── notFound.ts
│   ├── container/
│   │   └── index.ts
│   ├── routes/
│   │   └── index.ts
│   ├── app.ts
│   └── server.ts
├── tests/
│   ├── unit/
│   ├── integration/
│   └── helpers/
├── .env.example
├── tsconfig.json
└── package.json
```

Each module should contain the appropriate domain, application, infrastructure, and presentation responsibilities.

Do not force every simple module to contain unnecessary abstractions.

---

## 12. Object-Oriented Programming Requirements

Use OOP deliberately and consistently in the backend.

### Encapsulation

Domain entities must protect their internal state.

Booking status cannot be modified arbitrarily.

Use domain methods to enforce invariants.

### Abstraction

Use TypeScript interfaces for:

- User repositories.
- Service repositories.
- Slot repositories.
- Booking repositories.
- Password hashing.
- Token handling.
- Unit of Work.
- Other genuinely useful boundaries.

### Inheritance

Use inheritance for the application error hierarchy where appropriate.

Example:

```text
Error
└── AppError
    ├── ValidationError
    ├── UnauthorizedError
    ├── ForbiddenError
    ├── NotFoundError
    └── ConflictError
```

Keep domain errors independent of HTTP concerns where practical. Map domain failures to HTTP errors at the presentation boundary.

Do not create unnecessary inheritance hierarchies such as:

```text
BaseController → CrudController → SpecializedController
```

### Polymorphism

Support interchangeable infrastructure implementations through interfaces.

Example:

```typescript
interface IPasswordHasher {
  hash(password: string): Promise<string>;

  compare(
    password: string,
    hash: string
  ): Promise<boolean>;
}
```

Possible implementations:

- BcryptPasswordHasher
- FakePasswordHasher for unit testing

Use composition over inheritance.

---

## 13. SOLID Requirements

Explicitly apply all five SOLID principles.

### Single Responsibility Principle

Each class must have a clearly defined responsibility.

Controllers handle HTTP communication.

Services coordinate business operations.

Repositories handle persistence.

Domain entities enforce business invariants.

### Open/Closed Principle

Allow infrastructure implementations to be extended or replaced without unnecessarily modifying business logic.

### Liskov Substitution Principle

Repository and infrastructure implementations must honor their interfaces' behavioral contracts, not merely their TypeScript signatures.

### Interface Segregation Principle

Use focused interfaces rather than large generic interfaces exposing unrelated operations.

### Dependency Inversion Principle

High-level services depend on abstractions rather than concrete Prisma, bcrypt, or JWT implementations.

Example:

```typescript
class AuthService {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly passwordHasher: IPasswordHasher,
    private readonly tokenService: ITokenService
  ) {}
}
```

Do not instantiate infrastructure dependencies directly inside application services.

Avoid using OOP only for cosmetic purposes.

---

## 14. Dependency Injection and Composition Root

Use manual Constructor Dependency Injection.

Do not install a dependency injection framework unless there is a compelling documented reason.

Construct infrastructure and application dependencies in the composition root:

```text
apps/server/src/container/index.ts
```

Example:

```typescript
const userRepository = new PrismaUserRepository(prisma);

const passwordHasher = new BcryptPasswordHasher();

const tokenService = new JwtTokenService(config.jwt);

const authService = new AuthService(
  userRepository,
  passwordHasher,
  tokenService
);

const authController = new AuthController(authService);
```

Use module factory functions where they simplify initialization.

Keep service instances stateless with respect to individual HTTP requests.

Do not use mutable global variables for authenticated user information or request-specific state.

Use one appropriately managed Prisma client per application process rather than creating a new Prisma client for every request.

Implement graceful shutdown.

---

## 15. Repository and Unit of Work Patterns

Repositories must provide meaningful domain-oriented operations.

Do not expose raw Prisma query objects throughout the application layer.

Do not use a generic BaseRepository solely to reduce the number of lines of code.

Define a Unit of Work contract similar to:

```typescript
interface ITransactionContext {
  bookings: IBookingRepository;
  slots: ISlotRepository;
  services: IServiceRepository;
}

interface IUnitOfWork {
  execute<T>(
    operation: (
      context: ITransactionContext
    ) => Promise<T>
  ): Promise<T>;
}
```

Implement PrismaUnitOfWork using Prisma transactions.

All repositories participating in a transaction must use the same transaction client.

Application services must not accidentally use non-transactional repository instances inside transactional workflows.

Expose concurrency-safe repository operations where required.

Keep Prisma models and database-specific Decimal values within infrastructure boundaries. Map them appropriately into domain objects or DTOs.

---

## 16. REST API Standards

All API endpoints use the prefix:

```text
/api/v1
```

Use JSON request and response bodies.

Use camelCase properties.

Use ISO 8601 timestamps.

Use appropriate HTTP status codes.

### Success Response

```typescript
interface ApiSuccess<T> {
  success: true;
  data: T;
}
```

### Error Response

```typescript
interface ApiFailure {
  success: false;
  error: {
    code: string;
    message: string;
    details?: {
      field: string;
      message: string;
    }[];
  };
}
```

### Combined Type

```typescript
type ApiResponse<T> =
  | ApiSuccess<T>
  | ApiFailure;
```

Use these types throughout the application.

A 204 No Content response must not contain a JSON body.

### HTTP Status Codes

- 200 OK
- 201 Created
- 204 No Content
- 400 Bad Request
- 401 Unauthorized
- 403 Forbidden
- 404 Not Found
- 409 Conflict
- 429 Too Many Requests
- 500 Internal Server Error

### Pagination

Use offset-based pagination for booking history and administrator booking lists.

Default page size: 10.

Maximum page size: 100.

Validate pagination and filtering inputs.

Use deterministic ordering.

```typescript
interface PaginatedData<T> {
  items: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}
```

Provide OpenAPI/Swagger documentation describing the implemented API, authentication mechanism, request bodies, response structures, and error statuses.

---

## 17. REST API Endpoints

### Authentication

```text
POST   /api/v1/auth/register
POST   /api/v1/auth/login
POST   /api/v1/auth/logout
GET    /api/v1/auth/me
```

Registration request:

```json
{
  "firstName": "John",
  "lastName": "Smith",
  "email": "john@example.com",
  "password": "SecurePassword123!"
}
```

Login request:

```json
{
  "email": "john@example.com",
  "password": "SecurePassword123!"
}
```

Registration creates a CUSTOMER account.

Login sets an HttpOnly authentication cookie and returns a safe UserDTO.

Registration may require the user to log in afterward. Keep backend and frontend behavior consistent.

Logout clears the authentication cookie.

The current-user endpoint returns the authenticated user's safe profile.

### Services

```text
GET     /api/v1/services
GET     /api/v1/services/:id
GET     /api/v1/admin/services
POST    /api/v1/services
PATCH   /api/v1/services/:id
DELETE  /api/v1/services/:id
```

Public service endpoints return active services only.

Administrator service endpoints can access active and inactive services.

Service creation request:

```json
{
  "name": "Professional Haircut",
  "description": "Professional haircut and styling service",
  "durationMinutes": 30,
  "price": "5000.00"
}
```

DELETE implements soft deactivation.

PATCH supports explicit activation and deactivation where permitted.

### Time Slots

```text
GET     /api/v1/services/:id/slots
GET     /api/v1/admin/slots
POST    /api/v1/services/:id/slots
PATCH   /api/v1/slots/:id
DELETE  /api/v1/slots/:id
```

Public slot queries support a date range:

```text
GET /api/v1/services/:id/slots?from=...&to=...
```

Validate and limit the requested date range.

Return only bookable slots to public clients.

Slot creation request:

```json
{
  "startTime": "2026-12-07T10:00:00+04:00"
}
```

The backend calculates the end time.

Administrator slot queries should support filtering by service, date range, and availability as appropriate.

DELETE implements soft deactivation.

### Bookings

```text
POST    /api/v1/bookings
GET     /api/v1/bookings/me
GET     /api/v1/bookings/:id
PATCH   /api/v1/bookings/:id/cancel
GET     /api/v1/admin/bookings
PATCH   /api/v1/admin/bookings/:id/status
```

Booking creation request:

```json
{
  "slotId": "valid-slot-uuid"
}
```

The backend derives userId from the authenticated identity.

The backend reads priceAtBooking from the database.

The backend sets initial status to PENDING.

Administrator status update request:

```json
{
  "status": "CONFIRMED"
}
```

Never allow arbitrary state transitions.

Return HTTP 409 Conflict for invalid booking transitions or occupied slots when appropriate.

Use HTTP 403 or a consistent privacy-preserving HTTP 404 response when a user attempts to access another user's private booking.

### Dashboard

```text
GET /api/v1/admin/dashboard
```

Response:

```json
{
  "success": true,
  "data": {
    "totalBookings": 24,
    "pendingBookings": 8,
    "confirmedBookings": 10,
    "cancelledBookings": 2,
    "completedBookings": 4,
    "activeServices": 6
  }
}
```

All statistics must come from the database.

### Health Check

```text
GET /api/v1/health
```

Provide a lightweight health check for deployment.

Do not expose sensitive system configuration.

---

## 18. Shared Package

Create a shared TypeScript workspace package named:

```text
@bookly/shared
```

Suggested structure:

```text
packages/shared/
├── src/
│   ├── enums/
│   │   ├── user-role.ts
│   │   └── booking-status.ts
│   ├── types/
│   │   ├── api.ts
│   │   ├── user.ts
│   │   ├── service.ts
│   │   ├── slot.ts
│   │   ├── booking.ts
│   │   └── dashboard.ts
│   ├── schemas/
│   │   ├── auth.schema.ts
│   │   ├── service.schema.ts
│   │   ├── slot.schema.ts
│   │   └── booking.schema.ts
│   └── index.ts
├── package.json
└── tsconfig.json
```

The package must contain:

- UserRole.
- BookingStatus.
- UserDTO.
- ServiceDTO.
- TimeSlotDTO.
- BookingDTO.
- AdminBookingDTO.
- DashboardDTO.
- API response contracts.
- Pagination contracts.
- Shared Zod schemas.
- Request DTOs inferred from Zod where appropriate.

Ensure consistent role and status values between Prisma and the shared package.

Do not expose Prisma-generated models directly to the frontend.

Do not include backend secrets, database configuration, token signing code, or backend-only dependencies in the shared package.

Validate UUIDs, dates, numeric limits, pagination parameters, and allowed enum values.

Use strict object schemas where appropriate to prevent unwanted input properties.

### BookingDTO

Include:

```typescript
interface BookingDTO {
  id: string;
  status: BookingStatus;
  priceAtBooking: string;

  service: {
    id: string;
    name: string;
  };

  slot: {
    id: string;
    startTime: string;
    endTime: string;
  };

  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
}
```

AdminBookingDTO extends this contract with necessary customer information.

---

## 19. Authentication Architecture

Use JWT-based authentication with HttpOnly cookies.

Do not store JWTs in:

- localStorage
- sessionStorage
- Redux
- JavaScript-accessible application state

JWT payload should contain:

```typescript
interface JwtPayload {
  sub: string;
  role: UserRole;
  iat: number;
  exp: number;
}
```

Use secure signing algorithms and explicitly validate allowed algorithms.

Validate expiration and token claims.

Use a strong JWT secret from environment variables.

Use a one-hour access token lifetime for the MVP.

Production cookie configuration:

```typescript
{
  httpOnly: true,
  secure: true,
  sameSite: "lax",
  path: "/",
  maxAge: 60 * 60 * 1000
}
```

Use environment-appropriate secure cookie behavior for local development.

Logout must clear the cookie using matching relevant attributes.

Acknowledge that clearing the cookie does not revoke an already stolen stateless JWT.

Refresh-token rotation and server-side token revocation are outside the initial MVP.

Ensure that the authenticated user still exists.

Do not trust a role submitted through the request body.

Use trusted authentication middleware and server-side authorization checks.

---

## 20. Security Requirements

Implement security as part of the architecture, not as an afterthought.

Required protections:

- Secure password hashing.
- JWT signature and expiration validation.
- HttpOnly cookies.
- Secure cookies in production.
- SameSite cookie protection.
- CSRF protection.
- Server-side role-based access control.
- Resource ownership validation.
- Input validation using Zod.
- SQL injection prevention.
- Mass-assignment prevention.
- Helmet security headers.
- Authentication rate limiting.
- Reasonable general API rate limiting.
- Request body size limits.
- Centralized error handling.
- Safe logging.
- Environment variable validation.
- Secret management.
- Production HTTPS.

For CSRF protection, validate trusted Origin headers for state-changing browser requests, reject untrusted cross-origin requests, and define an explicit policy for missing Origin headers. Combine this with SameSite cookies and appropriate request content-type requirements.

Never use permissive credentialed CORS configuration.

Prefer a same-origin deployment so that CORS configuration is unnecessary in production.

Use Vite's development proxy for local frontend-to-backend API requests.

Configure Express trust proxy according to the actual deployment environment.

Never disable TLS certificate verification to make database connections work.

Do not log passwords, password hashes, JWTs, authentication cookies, database credentials, or sensitive environment variables.

Do not commit .env files.

Provide .env.example containing placeholder values only.

Validate environment variables at application startup.

Use generic production responses for unexpected server failures.

---

## 21. Centralized Error Handling

Implement an application error hierarchy.

Include machine-readable error codes such as:

```text
VALIDATION_ERROR
INVALID_CREDENTIALS
UNAUTHORIZED
FORBIDDEN
RESOURCE_NOT_FOUND
EMAIL_ALREADY_EXISTS
SERVICE_INACTIVE
SLOT_INACTIVE
SLOT_IN_PAST
SLOT_ALREADY_BOOKED
SLOT_OVERLAP
SLOT_HAS_BOOKINGS
INVALID_BOOKING_TRANSITION
BOOKING_TIME_RESTRICTION
RATE_LIMIT_EXCEEDED
INTERNAL_SERVER_ERROR
```

Use centralized Express error-handling middleware.

Controllers should not repeat try/catch logic unnecessarily.

Ensure rejected asynchronous controller promises reach the error handler using the selected Express version's supported mechanism.

Translate known database errors into meaningful application errors.

Unknown errors should be logged safely and return a generic HTTP 500 response.

Use request IDs where practical to make debugging easier.

Keep domain validation separate from HTTP response serialization.

---

## 22. Frontend Architecture

Use a Feature-Based Architecture.

The frontend must use functional React components and hooks.

Do not use class components merely because the backend uses OOP.

Suggested structure:

```text
apps/client/
├── public/
├── src/
│   ├── app/
│   │   ├── store.ts
│   │   ├── hooks.ts
│   │   ├── router.tsx
│   │   └── providers.tsx
│   ├── features/
│   │   ├── auth/
│   │   │   ├── api/
│   │   │   ├── components/
│   │   │   ├── guards/
│   │   │   └── hooks/
│   │   ├── services/
│   │   ├── slots/
│   │   ├── bookings/
│   │   │   ├── api/
│   │   │   ├── components/
│   │   │   └── bookingDraft.slice.ts
│   │   └── admin/
│   ├── shared/
│   │   ├── api/
│   │   │   └── baseApi.ts
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── utils/
│   │   └── constants/
│   ├── layouts/
│   │   ├── PublicLayout.tsx
│   │   ├── CustomerLayout.tsx
│   │   └── AdminLayout.tsx
│   ├── pages/
│   │   ├── public/
│   │   ├── customer/
│   │   └── admin/
│   ├── styles/
│   ├── App.tsx
│   └── main.tsx
├── index.html
├── vite.config.ts
├── tsconfig.json
└── package.json
```

Avoid excessively large components.

Extract reusable UI components when appropriate.

Keep business feature components close to their corresponding feature.

---

## 23. Redux State Management

Use Redux Toolkit and RTK Query.

Separate state into three categories.

### Server State

Managed by RTK Query:

- Current authenticated user.
- Services.
- Available slots.
- Customer bookings.
- Administrator bookings.
- Dashboard statistics.

### Global Client State

Managed by Redux Toolkit slices:

- Booking draft.
- Selected service.
- Selected booking date.
- Selected time slot.
- Shared UI state where necessary.
- Administrator sidebar state.

### Local Component State

Managed by React state or React Hook Form:

- Input fields.
- Form interaction state.
- Modal state.
- Temporary component state.

Do not duplicate RTK Query response data in separate Redux slices.

Do not store authentication JWTs in Redux.

Use the getMe query as the source of truth for authenticated user information.

Suggested store structure:

```typescript
{
  api: {},
  bookingDraft: {
    serviceId: null,
    selectedDate: null,
    slotId: null
  },
  ui: {
    sidebarOpen: false
  }
}
```

Create typed Redux hooks:

```typescript
useAppDispatch
useAppSelector
```

Configure Redux middleware properly.

Enable RTK Query setupListeners when using focus or reconnect refetching.

---

## 24. RTK Query Architecture

Create a single baseApi instance.

Use endpoint injection for individual feature modules.

```typescript
const baseApi = createApi({
  reducerPath: "api",

  baseQuery: fetchBaseQuery({
    baseUrl: "/api/v1",
    credentials: "include"
  }),

  tagTypes: [
    "User",
    "Service",
    "Slot",
    "Booking",
    "Dashboard"
  ],

  endpoints: () => ({})
});
```

Implement feature API modules:

```text
authApi
servicesApi
slotsApi
bookingsApi
adminApi
dashboardApi
```

Use typed request and response contracts.

Unwrap the standard API success response consistently.

Use RTK Query tags for cache invalidation.

### Cache Invalidation Rules

- Login: refresh current user.
- Logout: clear authenticated data and reset API cache.
- Service creation: invalidate Service and Dashboard.
- Service modification: invalidate Service and Slot.
- Service deactivation: invalidate Service, Slot, and Dashboard.
- Slot creation: invalidate Slot.
- Slot modification: invalidate Slot.
- Booking creation: invalidate Booking, Slot, and Dashboard.
- Booking cancellation: invalidate Booking, Slot, and Dashboard.
- Booking status update: invalidate Booking, Slot, and Dashboard.

Handle HTTP 409 booking conflicts by displaying an informative message, refreshing availability, and allowing the customer to select another slot.

Use appropriate loading, error, empty, and success states.

Do not treat cached slot availability as a guarantee that the slot is still available on the server.

---

## 25. Frontend Authentication and Authorization

On application initialization, request:

```text
GET /api/v1/auth/me
```

The browser automatically includes the authentication cookie.

Distinguish between:

- Authentication loading.
- Authenticated user.
- Unauthenticated user.
- Network or server error.

Do not redirect users to login while the initial authentication query is still loading.

Do not treat all API failures as unauthenticated states.

Implement route guards:

```text
RequireAuth
RequireRole
GuestOnly
```

Handle expired authentication sessions gracefully.

After logout, clear sensitive cached data and reset booking drafts as appropriate.

Frontend route guards are for navigation and user experience only.

Real authorization must always be enforced by the backend.

---

## 26. Frontend Routes and Pages

### Public Routes

```text
/
/services
/services/:id
/login
/register
```

### Customer Routes

```text
/book/:serviceId
/account/bookings
```

### Administrator Routes

```text
/admin
/admin/services
/admin/slots
/admin/bookings
```

### Additional Routes

```text
* → NotFoundPage
```

### Layouts

PublicLayout:

- Header.
- Navigation.
- Authentication actions.
- Main content.
- Footer.

CustomerLayout:

- Customer navigation.
- Booking-related pages.
- Account actions.

AdminLayout:

- Sidebar.
- Dashboard navigation.
- Responsive mobile navigation.
- Administrator account actions.
- Main content area.

### Home Page

Include:

- Professional navigation bar.
- Hero section.
- Clear primary call to action.
- Featured services from the real API.
- Explanation of the booking process.
- Responsive footer.

### Services Page

Include:

- Responsive service cards.
- Service name.
- Description.
- Duration.
- Price.
- Booking action.
- Loading skeletons.
- Empty state.
- API error handling.

### Booking Page

Include:

- Selected service summary.
- Date selection.
- Available appointment time slots.
- Selected time.
- Duration.
- Price.
- Booking confirmation.
- Loading state.
- Error state.
- Double-booking conflict handling.

Disable repeated submission while a request is pending.

After successful booking, show confirmation and provide access to the booking history.

### My Bookings Page

Include:

- Customer's booking history.
- Upcoming appointments.
- Service information.
- Date and time.
- Price at booking.
- Booking status.
- Pagination.
- Cancellation action where permitted.
- Cancellation confirmation dialog.
- Empty state.

### Administrator Dashboard

Include real database-backed statistics:

- Total bookings.
- Pending bookings.
- Confirmed bookings.
- Cancelled bookings.
- Completed bookings.
- Active services.

Include a booking-status distribution visualization if practical.

### Administrator Services Page

Include:

- Services table or responsive list.
- Create service form.
- Edit service form.
- Activation and deactivation controls.
- Price and duration information.
- Form validation.
- Success and failure feedback.

### Administrator Time Slots Page

Include:

- Service selection.
- Date and time selection.
- Time slot creation.
- Existing slot list.
- Filters.
- Availability and activity status.
- Eligible editing and deactivation controls.
- Overlapping time-slot error handling.

### Administrator Bookings Page

Include:

- Paginated booking list.
- Customer information.
- Service information.
- Appointment date and time.
- Price at booking.
- Status filtering.
- Confirmation action.
- Cancellation action.
- Completion action.
- Context-appropriate status controls.
- Confirmation dialogs for consequential changes.

Only show available state transitions, but always enforce the rules on the backend.

---

## 27. UI/UX and Design System

Create a professional, modern, polished SaaS-style interface.

Do not create a generic-looking unfinished student project.

The interface should feel like a coherent appointment booking product.

### Design Direction

- Minimalist.
- Clean.
- Spacious.
- Modern typography.
- Clear information hierarchy.
- Consistent spacing.
- Responsive layouts.
- Subtle shadows.
- Restrained use of animation.
- Accessible contrast.

### Color Palette

```text
Primary:     #4F46E5
Text:        #0F172A
Background:  #F8FAFC
Surface:     #FFFFFF
Border:      #E2E8F0
Success:     #16A34A
Warning:     #CA8A04
Error:       #DC2626
Info:        #2563EB
Muted:       #64748B
```

### Typography

Use Inter or a comparable modern sans-serif typeface.

Provide suitable fallback fonts.

### Booking Status Styling

- PENDING: amber.
- CONFIRMED: green.
- CANCELLED: red.
- COMPLETED: blue.

Do not communicate status using color alone.

### Reusable UI Components

Create reusable components where appropriate:

```text
Button
Input
Select
Modal
Badge
Spinner
Skeleton
Pagination
EmptyState
ErrorState
ConfirmDialog
ServiceCard
BookingCard
StatusBadge
```

Use semantic HTML.

Provide accessible labels and keyboard navigation.

Implement visible focus styles.

Ensure usable mobile layouts.

Use consistent button states:

- Default.
- Hover.
- Focus.
- Loading.
- Disabled.

Avoid unnecessary animations or heavy assets.

Do not add broken image links or nonfunctional decorative controls.

---

## 28. Form Management

Use React Hook Form and Zod.

Use shared validation schemas from @bookly/shared whenever the client and server share the same input contract.

Frontend validation is for immediate user feedback.

Backend validation is the authoritative security boundary.

Display meaningful field-level validation errors.

Handle server-side validation errors.

Disable form submission while pending.

Prevent unintended duplicate form submissions.

Use appropriate input types, autocomplete attributes, and password visibility controls.

Do not persist passwords in global state.

---

## 29. Testing Requirements

Testing is mandatory.

Write meaningful tests rather than tests that only improve coverage numbers.

### Unit Tests

Test:

- Booking domain state transitions.
- Booking confirmation time restrictions.
- Customer cancellation time restrictions.
- Administrator cancellation behavior.
- Booking completion time restrictions.
- Authentication service behavior.
- Password hasher abstraction.
- Registration role assignment.
- Validation schemas.
- Application service business rules.
- Dependency injection with test implementations.

Use deterministic dates.

### Integration Tests

Use Supertest and a real isolated PostgreSQL test database where database behavior is relevant.

Test:

- Successful registration.
- Duplicate email rejection.
- Invalid registration input.
- Login with valid credentials.
- Login with invalid credentials.
- Authentication cookie handling.
- Unauthorized protected requests.
- Customer access to administrator endpoints.
- Administrator service creation.
- Time slot creation.
- Overlapping slot rejection.
- Booking creation.
- Booking history.
- Booking ownership.
- Booking cancellation.
- Booking confirmation.
- Booking completion.
- Historical price preservation.
- Service deactivation behavior.
- Invalid state transitions.
- Validation errors.
- CSRF protection.

### Concurrency Tests

Mandatory scenario:

1. Create an active service.
2. Create a future available slot.
3. Create two customer accounts.
4. Send two concurrent authenticated booking requests.
5. Assert exactly one HTTP 201 response.
6. Assert exactly one HTTP 409 response.
7. Verify that the database contains exactly one active booking.

Also test concurrent slot creation for overlapping time intervals.

Test conflicting booking state transitions where practical.

Do not use an in-memory repository as proof that PostgreSQL concurrency guarantees work.

### Frontend Tests

Prioritize critical behavior:

- Protected route behavior.
- Authentication loading and error states.
- Booking submission.
- Booking conflict handling.
- Relevant validation behavior.

### Test Database Safety

Use a dedicated test database or isolated test schema.

Never run destructive test operations against a production database.

Require explicit test database configuration.

If the real test database is unavailable, clearly report integration tests as not executed. Do not claim they passed.

---

## 30. Seed Data

Implement an idempotent seed script.

Seed the initial administrator using:

```text
ADMIN_EMAIL
ADMIN_PASSWORD
ADMIN_FIRST_NAME
ADMIN_LAST_NAME
```

Hash the administrator password.

Do not hardcode production credentials.

Do not print passwords.

Running the seed repeatedly must not create duplicate administrators or unexpectedly reset existing credentials.

Provide optional demonstration services and future time slots.

Demo slots must be generated relative to the execution date rather than using dates that quickly expire.

Separate demo seeding from required production administrator initialization.

All UI data must come from the real backend and database.

---

## 31. Environment Configuration

Provide documented environment variables.

Example:

```dotenv
NODE_ENV=development
PORT=3000

DATABASE_URL=
TEST_DATABASE_URL=

JWT_SECRET=
JWT_EXPIRES_IN=1h

APP_ORIGIN=http://localhost:5173
BUSINESS_TIMEZONE=Asia/Yerevan

ADMIN_EMAIL=
ADMIN_PASSWORD=
ADMIN_FIRST_NAME=
ADMIN_LAST_NAME=
```

Adapt database connection configuration to the installed Prisma version and Neon requirements.

Use a separate direct migration connection where needed.

Do not commit real credentials.

Validate all required runtime environment variables.

Ensure development, test, and production configurations are clearly separated.

---

## 32. Production Deployment Architecture

Deploy the frontend and backend together on one Render Web Service.

```text
Browser
   │
   │ HTTPS
   ▼
Render Web Service
   ├── Express REST API
   └── React production build
          │
          ▼
Neon PostgreSQL
```

The Express backend must:

- Serve /api/v1 routes.
- Serve the compiled React frontend using static file middleware.
- Support client-side React Router navigation.
- Return the frontend entry point for appropriate non-API application routes.
- Preserve API 404 responses instead of returning index.html for unknown API routes.
- Listen on the PORT environment variable.
- Bind appropriately for the hosting environment.

The frontend must use relative API URLs:

```text
/api/v1
```

During development, configure the Vite proxy.

During production, both applications must share the same origin.

Provide:

- Correct build commands.
- Correct production start command.
- Production-safe database migration commands.
- render.yaml or equivalent documented Render configuration.
- Neon database connection instructions.
- Environment variable setup instructions.
- Health check configuration.
- Administrator initialization instructions.
- Deployment verification checklist.

Use production-safe migrations, such as prisma migrate deploy.

Do not use destructive database reset commands in production.

Do not place secret values inside render.yaml.

Do not claim successful deployment unless a real public URL has been deployed and verified.

If external account setup or credentials are required, identify the exact steps I must perform.

Document free-tier cold-start behavior and any relevant limitations.

---

## 33. Documentation

Create a comprehensive README.md.

Include:

1. Project overview.
2. Product features.
3. Technology stack.
4. Monorepo structure.
5. Backend architectural layers.
6. OOP implementation.
7. SOLID implementation examples.
8. Design patterns and why they were selected.
9. Database entity relationships.
10. Database constraints.
11. Booking state machine.
12. Double-booking prevention strategy.
13. Authentication architecture.
14. API endpoints.
15. Environment variables.
16. Local installation instructions.
17. Database setup.
18. Database migration instructions.
19. Administrator initialization.
20. Demo data instructions.
21. Development commands.
22. Testing commands.
23. Production build instructions.
24. Render and Neon deployment instructions.
25. Known limitations.
26. Future improvements.

Include Mermaid architecture diagrams where useful.

Document actual architectural decisions rather than generic textbook definitions.

Explain why Node.js being single-threaded does not eliminate database concurrency problems.

Explain how database constraints complement application-level validation.

Explain how Constructor Dependency Injection supports testing.

---

## 34. Scope Limitations

Do not implement the following in the MVP:

- Microservices.
- Kubernetes.
- Redis.
- WebSockets.
- Event sourcing.
- CQRS.
- Complex generic BaseRepository abstractions.
- Dependency injection frameworks.
- Online payments.
- Email notifications.
- SMS notifications.
- Staff management.
- Multiple organizations or multi-tenancy.
- Refresh token rotation.
- Complex reporting systems.

Do not introduce NestJS.

The purpose of this project is to demonstrate the ability to build an organized Node.js architecture using Express and TypeScript.

Apply KISS, DRY, YAGNI, Separation of Concerns, and SOLID pragmatically.

---

## 35. Implementation Phases

Work incrementally.

### Phase 1 — Project Initialization

- Inspect the existing repository.
- Inspect installed Node.js and npm versions.
- Preserve existing valid files.
- Configure npm workspaces.
- Initialize frontend and backend applications.
- Configure the shared package.
- Configure TypeScript.
- Configure ESLint and Prettier.
- Install dependencies.
- Configure development and build scripts.
- Create a minimal working Express application.
- Create a minimal working React application.
- Configure the Vite API proxy.
- Implement the health endpoint.
- Verify installation, development startup, type checking, and production build.

### Phase 2 — Database and Infrastructure

- Configure Prisma and PostgreSQL.
- Implement the four-entity database schema.
- Create migrations.
- Implement database constraints.
- Implement concurrency safeguards.
- Configure environment validation.
- Implement database connection lifecycle.
- Implement administrator and optional demo seeding.
- Verify migrations and database connectivity.

### Phase 3 — Backend Foundation and Authentication

- Implement shared DTOs and schemas.
- Implement error hierarchy.
- Implement centralized error handling.
- Implement dependency injection.
- Implement security adapters.
- Implement user repository.
- Implement AuthService.
- Implement AuthController.
- Implement authentication and authorization middleware.
- Implement registration, login, logout, and current-user endpoints.
- Write authentication tests.

### Phase 4 — Services and Time Slots

- Implement service module.
- Implement service management.
- Implement slot module.
- Implement time slot availability.
- Implement slot management.
- Implement overlap prevention.
- Implement service and slot business rules.
- Write tests.

### Phase 5 — Bookings and Dashboard

- Implement Booking domain entity.
- Implement Repository Pattern.
- Implement Unit of Work.
- Implement transactional booking creation.
- Implement state transitions.
- Implement cancellation.
- Implement customer booking history.
- Implement administrator booking management.
- Implement dashboard statistics.
- Implement concurrency tests.

### Phase 6 — Frontend Foundation

- Configure Redux Toolkit.
- Configure RTK Query.
- Configure shared API contracts.
- Configure routing.
- Implement route guards.
- Implement authentication lifecycle.
- Implement layouts.
- Implement reusable UI components.
- Establish the design system.

### Phase 7 — Complete Frontend Features

- Implement landing page.
- Implement services page.
- Implement authentication pages.
- Implement booking page.
- Implement booking history.
- Implement administrator dashboard.
- Implement service management.
- Implement slot management.
- Implement booking management.
- Connect every feature to the real API.
- Implement all required loading and error states.
- Verify responsive layouts.

### Phase 8 — Quality Assurance and Deployment

- Run TypeScript checks.
- Run ESLint.
- Run unit tests.
- Run integration tests.
- Run concurrency tests.
- Fix discovered issues.
- Verify production build.
- Verify production startup.
- Verify database migrations.
- Verify SPA routing.
- Verify environment configuration.
- Complete Swagger documentation.
- Complete README documentation.
- Prepare Render and Neon deployment.
- Verify the deployed application when credentials and hosting access are available.

---

## 36. Acceptance Criteria

The project is complete only when the following criteria are satisfied:

- The monorepo installs successfully.
- Both applications compile successfully.
- TypeScript strict mode is enabled.
- The backend starts successfully.
- The frontend starts successfully.
- The frontend communicates with the real backend.
- Database migrations work.
- Administrator initialization works.
- Customers can register and log in.
- Authentication survives page reloads while the token is valid.
- Customers can log out.
- Customers can browse real services.
- Customers can view real available slots.
- Customers can create bookings.
- Customers can view and cancel their own eligible bookings.
- Administrators can manage services and slots.
- Administrators can manage booking statuses.
- Administrator statistics come from the database.
- Unauthorized requests are rejected.
- Customers cannot access other customers' private bookings.
- Password hashes are never exposed.
- Invalid input is rejected.
- Database constraints are enforced.
- Double bookings are prevented.
- Overlapping active slots are prevented.
- Booking prices are historically preserved.
- Invalid state transitions are rejected.
- Production builds work.
- Required tests are implemented and executed where infrastructure permits.
- The frontend is responsive.
- The README contains complete setup instructions.
- Deployment configuration is available.
- The application is publicly deployed and verified before final submission.

Do not mark a criterion as completed without evidence.

---

## 37. Engineering Standards

Throughout implementation:

- Avoid TypeScript any unless absolutely necessary and explicitly justified.
- Do not suppress TypeScript errors using unnecessary ts-ignore directives.
- Prefer clear naming conventions.
- Keep functions and classes focused.
- Keep controllers thin.
- Keep business logic outside HTTP controllers.
- Keep database details outside application services.
- Avoid duplicated business logic.
- Avoid unnecessary abstraction.
- Avoid circular dependencies.
- Use consistent formatting.
- Remove unused imports and dependencies.
- Handle errors explicitly.
- Preserve security boundaries.
- Do not hardcode secrets.
- Do not introduce unrelated features.
- Do not overwrite existing valid work without a clear reason.
- Do not execute destructive commands against existing databases.
- Do not fabricate test results or deployment results.

When architectural decisions conflict with implementation details, preserve the business requirements and document the necessary technical adjustment.

Use official documentation for installed library versions when compatibility is uncertain.

---

## 38. Your Working Instructions

You are operating inside the existing Bookly project repository.

First inspect the current directory structure and existing configuration.

Do not assume the repository is empty.

Create an implementation checklist based on this specification.

Create an AGENTS.md file containing the important architecture, coding standards, security rules, and project constraints so that future Codex sessions maintain consistency.

Create project documentation that preserves this specification and implementation progress.

Then begin Phase 1 — Project Initialization.

Actually implement the required files and configurations instead of providing only theoretical explanations.

Work incrementally and run appropriate verification commands after meaningful changes.

At the end of every completed phase, report:

1. What was implemented.
2. Which files were created or modified.
3. Which architecture decisions were applied.
4. Which commands were executed.
5. Type checking results.
6. Test results.
7. Build results.
8. Problems or blockers.
9. Any deviations from this specification.
10. The next implementation phase.

If an external database URL, API credential, or hosting account is required, do not invent credentials. Continue with tasks that do not require those credentials and provide exact instructions for configuring the missing dependency.

Do not attempt to implement the entire application in one uncontrolled operation.

For the first execution, complete Phase 1, verify it, and stop with a detailed verification report before starting Phase 2.

The final goal is a complete, secure, maintainable, tested, publicly deployed application that demonstrates professional full-stack development and a strong understanding of Node.js, TypeScript, OOP, SOLID, database engineering, and modern React architecture.

Begin by inspecting the repository and implementing Phase 1.