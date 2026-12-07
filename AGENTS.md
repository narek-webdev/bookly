# Bookly engineering guide

Read [the project specification](docs/specification.md) and [implementation checklist](docs/implementation.md) before changing scope. Work in the current authorized phase and record commands, observed results, and blockers. Keep the README aligned with functionality that exists.

## Workspace and code

- Use npm workspaces and one root lockfile. Target Node.js 24, strict TypeScript, and native ESM in the server and shared package. Use Node-compatible `.js` suffixes for relative imports in compiled packages.
- Keep `app.ts` importable without opening a listener. Handle runtime configuration and process lifecycle in `server.ts`.
- Keep Express as a modular monolith. Use thin HTTP controllers, application use cases, domain rules, and infrastructure adapters. Wire dependencies with constructors in the composition root. Use repositories and a Unit of Work for transactional data access.
- Keep domain entities independent of Express and Prisma. Inject a clock for time-sensitive business rules. Use focused strategies and adapters for hashing and tokens. Introduce factories when construction warrants one.
- Use feature-based React. Keep server state in RTK Query, shared DTOs and Zod contracts in `@bookly/shared`, and transient form state in React Hook Form. Use relative `/api/v1` requests.
- Run type checking, lint, relevant tests, and the build after changes. Record integration tests as unexecuted when the isolated PostgreSQL database is unavailable.

## Data and security

- Use explicit field selection and validate untrusted inputs. Enforce authentication, roles, ownership, and CSRF protection on the backend. Store JWTs in HttpOnly cookies and hash passwords with bcrypt within its byte limit. Keep credentials and raw infrastructure errors out of responses and logs.
- Use the shared JSON response shape for the API. Keep unknown API requests out of the SPA fallback. Keep local credentials in ignored environment files and commit examples with placeholders only.
- Use PostgreSQL TIMESTAMPTZ for absolute appointment instants and Asia/Yerevan as the default display timezone. Use Decimal for AMD prices, serialize monetary amounts as strings, and capture the price when creating a booking.
- Preserve booking history and timestamps. Deactivate services and slots rather than physically deleting records. Derive availability from active bookings.
- Preserve database CHECK constraints, the partial unique index for active bookings, and the active-slot overlap exclusion constraint. Coordinate edits and booking operations with a consistent lock order. Keep transitions inside the Booking entity and persist them safely under concurrency.
- Use a dedicated test database for destructive test setup. Use deploy migrations for production and seed administrators from environment variables. Public registration assigns CUSTOMER only.

## MVP scope

Keep the product single-organization and service-based. The MVP excludes payments, notifications, staff management, multi-tenancy, refresh token rotation, distributed architecture, and reporting beyond booking statistics. Follow the Express stack in the specification. Verify external deployment before reporting a public URL.
