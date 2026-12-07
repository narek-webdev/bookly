# Bookly architecture

Bookly serves one organization in a single Express process. Its production build serves the React application and JSON API from the same origin. The browser sends relative requests through RTK Query, so the session cookie stays on the application origin. During development, Vite proxies requests under `/api`.

## System

```mermaid
flowchart LR
    Browser["Browser · React Router and RTK Query"]
    Edge["Render HTTPS edge"]
    subgraph Service["Render Node.js Web Service"]
        Frontend["Vite production assets"]
        Express["Express · API, Swagger, and SPA routing"]
        Prisma["Prisma Client and pg adapter"]
        Express --> Frontend
        Express --> Prisma
    end
    Browser -->|HTTPS| Edge -->|HTTP| Express
    Prisma -->|PostgreSQL over TLS| Neon[("Neon PostgreSQL")]
```

## Database model

```mermaid
erDiagram
    USER ||--o{ BOOKING : makes
    SERVICE ||--o{ TIME_SLOT : offers
    TIME_SLOT ||--o{ BOOKING : holds

    USER {
        uuid id PK
        string email UK
        enum role
    }
    SERVICE {
        uuid id PK
        decimal price
        integer duration_minutes
        boolean is_active
    }
    TIME_SLOT {
        uuid id PK
        uuid service_id FK
        timestamptz start_time
        timestamptz end_time
        boolean is_active
    }
    BOOKING {
        uuid id PK
        uuid user_id FK
        uuid slot_id FK
        enum status
        decimal price_at_booking
        timestamptz cancelled_at
    }
```

The database restricts deletion of referenced parents. Services and slots are deactivated to preserve history. PostgreSQL stores absolute times in `TIMESTAMPTZ(3)` and AMD amounts in `DECIMAL(10,2)`. Repositories serialize amounts as exact decimal strings. HTTP responses use UTC ISO 8601 timestamps. The frontend presents appointment times in Asia/Yerevan.

## Backend dependency boundaries

```mermaid
flowchart TD
    Container["createContainer"] --> Controllers
    Container --> UseCases
    Container --> Adapters
    Controllers["AuthController, BookingController, ServiceController, SlotController, DashboardController"]
    UseCases["AuthService, BookingService, ServiceService, SlotService, DashboardService"]
    Domain["Booking entity and TimeSlot rules"]
    Interfaces["Repository interfaces, IUnitOfWork, IPasswordHasher, ITokenService, Clock"]
    Adapters["Prisma repositories, PrismaUnitOfWork, BcryptPasswordHasher, JwtTokenService"]
    Controllers --> UseCases
    UseCases --> Domain
    UseCases --> Interfaces
    Adapters -. implement .-> Interfaces
    Adapters --> Postgres[("PostgreSQL")]
```

Controllers translate HTTP requests and delegate application decisions. Constructor injection lets tests supply repositories, token and password implementations, and a fixed clock. Each repository exposes operations needed by a feature. `PrismaUnitOfWork` creates transaction-scoped repositories for one interactive transaction. `Booking` encapsulates the status and cancellation invariants and can be tested without Express or Prisma. These boundaries separate HTTP, rules, and persistence and allow infrastructure implementations to be substituted through their interfaces.

## Authentication

```mermaid
sequenceDiagram
    participant Browser
    participant HTTP as AuthController and middleware
    participant Auth as AuthService
    participant DB as PrismaUserRepository
    participant Crypto as bcrypt and JwtTokenService
    Browser->>HTTP: POST /api/v1/auth/login with matching Origin
    HTTP->>HTTP: Rate limit, require JSON, validate body
    HTTP->>Auth: login(credentials)
    Auth->>DB: Look up normalized email
    Auth->>Crypto: Compare password and sign HS256 token
    HTTP-->>Browser: Public user and HttpOnly session cookie
    Browser->>HTTP: GET /api/v1/auth/me with cookie
    HTTP->>Crypto: Verify token, issuer, audience, expiry
    HTTP->>Auth: Load authenticated user
    Auth->>DB: Read current user and role
    HTTP-->>Browser: Current public user
    Browser->>HTTP: POST /api/v1/auth/logout with matching Origin
    HTTP-->>Browser: 204 and expired session cookie
```

The same origin check applies to protected mutations and public auth mutations. Protected operations read the current persisted user and check role and ownership on the server. Customers receive a 404 when a booking is outside their scope. The cookie is host-only, HttpOnly and SameSite=Lax, with Secure in production. Logout clears browser state and the cookie. Issued JWTs have a one-hour lifetime.

## Booking creation

```mermaid
sequenceDiagram
    participant Client
    participant Handler as BookingController
    participant Bookings as BookingService
    participant UoW as PrismaUnitOfWork
    participant DB as PostgreSQL
    Client->>Handler: POST /api/v1/bookings
    Handler->>Bookings: create(customer, slotId)
    Bookings->>UoW: Start transaction at READ COMMITTED
    UoW->>DB: Find slot reference
    UoW->>DB: Lock service then slot
    Bookings->>Bookings: Check activity and future start
    UoW->>DB: Look for active booking
    alt Slot still available
        UoW->>DB: Insert PENDING with captured service price
        DB-->>UoW: Enforce partial unique index and commit
        Handler-->>Client: 201 with booking DTO
    else Slot already reserved
        UoW->>DB: Roll back
        Handler-->>Client: 409 SLOT_ALREADY_BOOKED
    end
```

Multiple Node requests can interleave database operations and multiple processes can use the same database. A read followed by an insert can race. Writes acquire locks in service, slot, then booking order when those records are involved. A contender rechecks the committed state after obtaining the lock. The consistent order coordinates rescheduling, deactivation, price changes and transitions with booking creation. The partial unique index on `slot_id` for PENDING and CONFIRMED independently prevents two active bookings for the same slot. The GiST exclusion constraint rejects overlapping active slots for the same service using half-open time intervals. CHECK constraints enforce positive durations, ordered timestamps and nonnegative prices.

## Booking states

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> CONFIRMED: Administrator before start
    PENDING --> CANCELLED: Owner before start or administrator
    CONFIRMED --> CANCELLED: Owner before start or administrator
    CONFIRMED --> COMPLETED: Administrator at or after end
    CANCELLED --> [*]
    COMPLETED --> [*]
```

Transitions run on the domain entity after acquiring the appointment and booking locks. The transaction persists the new state and cancellation timestamp together. Public availability derives from current slot and service activity, the slot start time, and the absence of a PENDING or CONFIRMED booking.
