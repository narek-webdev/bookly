# Bookly implementation checklist

[Full project specification](specification.md)

## Phase 1 · Project initialization

- [x] Inspect the repository and installed Node.js and npm versions.
- [x] Configure npm workspaces, a root lockfile, strict TypeScript, ESLint, and Prettier.
- [x] Implement the Express entry point, React app, shared package, and health contract.
- [x] Wire development, test, type check, lint, build, and production startup.
- [x] Verify dependency installation, both servers, the proxy, the production build, and production routing.

## Phase 2 · Database and infrastructure

- [x] Configure Prisma and implement the PostgreSQL schema, migrations, integrity constraints, and connection lifecycle.
- [x] Validate database configuration and implement real migration and seed scripts.
- [x] Verify local PostgreSQL connectivity, migrations, and idempotent administrator and relative-date demo seeds.
- [x] Verify database constraints, Unit of Work rollback, and concurrent booking and slot inserts on a separate local PostgreSQL test database.
- [x] Authenticate Neon CLI, verify hosted connectivity and migrations, and run the database suite on a separate Neon test branch.
- [x] Initialize the hosted administrator and verify that a repeat seed preserves the account and bcrypt hash.
- [x] Seed hosted demo services and available slots, verify their constraints, and confirm repeat execution preserves the rows.
- [x] Verify all three foreign-key deletion restrictions and demo seed behavior on the isolated Neon test database.
- [x] Complete the final Phase 2 checks and record the remaining dependency warning for final QA.

**PASS.** See the [final verification gate](#phase-2-final-verification-gate--december-6-2026) for the evidence and exact test counts.

## Phase 3 · Backend foundation and authentication

- [x] Add domain and HTTP errors, dependency injection, repositories, DTOs, and Zod schemas.
- [x] Add bcrypt and JWT adapters, HttpOnly cookies, CSRF protection, rate limiting, and access middleware.
- [x] Implement registration, login, logout, current-user lookup, and tests.

**PASS.** See [Phase 3 verification](#phase-3-verification--december-6-2026) for the test totals and production smoke results.

## Phase 4 · Services and time slots

- [x] Implement public browsing and availability, admin service and slot management, and soft deactivation.
- [x] Enforce interval, overlap, scheduling, and history rules with database-backed tests.

**PASS.** See [Phase 4 verification](#phase-4-verification) for the test totals, concurrency results and read-only production checks.

## Phase 5 · Bookings and dashboard

- [x] Implement transactional booking creation with price snapshots and the Booking state machine.
- [x] Implement customer history and cancellation, admin booking management, and database-backed dashboard counts.
- [x] Test ownership, transitions, price history, and concurrent booking, overlap, and update requests.

**PASS.** See [Phase 5 verification](#phase-5-verification) for results and API choices.

## Phase 6 · Frontend foundation

- [x] Configure Redux Toolkit, RTK Query, routing, access guards, and the authentication lifecycle.
- [x] Establish layouts, reusable UI components, accessible styles, and shared form validation.

## Phase 7 · Frontend features

- [x] Implement public service discovery, customer booking and history, and all administrator screens.
- [x] Connect features to real APIs. Verify responsive layouts, forms, pending states, errors, and confirmation flows.

## Phase 8 · Quality assurance and deployment

- [x] Run all checks, exercise deployment-style startup, and complete Swagger and README documentation.
- [x] Verify current Render and Neon free-tier settings and prepare deployment configuration.
- [ ] Publish through authorized accounts and verify the public URL and core flows against the acceptance criteria.

## Verification log

Phase 1 baseline on December 6, 2026. The repository had no commits and contained an untracked npm initialization manifest. Installed versions were Node.js 24.13.0 and npm 11.6.2.

### Phase 1 results · December 6, 2026

| Check                                     | Observed result                                                                                                                                                                                                                                   |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm install`                             | Generated the root lockfile. npm reported zero vulnerabilities during installation.                                                                                                                                                               |
| `npm ci --offline --no-audit`             | Installed from the lockfile in a fresh temporary copy using the populated npm cache.                                                                                                                                                              |
| `npm run typecheck`                       | Strict TypeScript checks passed for all three workspaces.                                                                                                                                                                                         |
| `npm run lint` and `npm run format:check` | ESLint and Prettier checks passed.                                                                                                                                                                                                                |
| `npm run test`                            | All three Vitest/Supertest checks passed. They exercise the health contract, JSON 404s, and unsupported methods. PostgreSQL tests are pending later phases.                                                                                       |
| `npm run build`                           | Compiled shared ESM and declarations, compiled Express ESM, and bundled the React client.                                                                                                                                                         |
| `npm run dev`                             | Express and Vite started. Direct and proxied health requests returned HTTP 200. Vite and Express used the same custom root `.env` port.                                                                                                           |
| `NODE_ENV=production npm run start`       | The root page, a nested client URL, and the built JS asset returned HTTP 200. Unknown API URLs returned JSON 404s. A missing asset and a non-HTML request to the nested client URL returned 404. The exported `PORT` took precedence over `.env`. |
| Headless Chrome                           | The page reported live API connectivity in development and production, using 390px and 1280px window settings respectively.                                                                                                                       |

The managed sandbox blocked local listeners. The HTTP suite and startup checks passed with network-enabled execution. The development server uses the scoped `tsx` watcher after Node's broad module watcher hit a file-descriptor limit in the sandbox.

The next phase adds Prisma, PostgreSQL migrations and concurrency constraints, database connectivity, and administrator seeding. The real `db:migrate` and `db:seed` commands belong to that phase. The hosting configuration and public deployment remain in Phase 8.

### Architecture and verification gate · December 6, 2026

**PASS — Ready for Phase 2.** Phase 2 work is pending authorization.

- Confirmed lockfile v3 links exactly the three private workspaces. Effective TypeScript configurations are strict, and Node resolved the compiled shared package from both application directories.
- Reran `npm install`, `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run test`, and `npm run build`. npm reported zero vulnerabilities. The two HTTP suites passed all seven tests. A fresh temporary copy also passed `npm ci --offline --no-audit` and `npm run build`.
- Matched Vite's proxy port parsing to Express, replaced newer browser abort methods with an AbortController and timer, and made malformed client URL errors return a generic HTTP 400. Added four production routing tests.
- Started both development servers and the production server. Verified direct and proxied health requests, compiled HTML/JS/CSS, nested HTML navigation, API JSON 404s, and invalid-port rejection. Headless Chrome verified real health requests at 390px and 1280px, plus timeout, retry, and recovery with the newer AbortSignal methods disabled.
- Confirmed the ignore rules exclude local environment files and build output. The repository has no commits, and the working-source scan found no hardcoded credentials. Database behavior, authentication, React Router workflows, and public hosting remain in later phases.

### Phase 2 PostgreSQL verification · December 6, 2026

**Local PostgreSQL baseline.** Neon CLI 9.15.0 generated a local project link and a PostgreSQL-only policy. The initial link check preceded browser authentication. The CLI was run with agent setup disabled. The hosted verification below records the subsequent checks.

| Verification                                    | Result                                                                                                                                                                     |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime and CLI                                 | Prisma Client, CLI, and PostgreSQL adapter 7.10.1. The disposable PostgreSQL instance reported version 19.0.                                                               |
| `npm run db:validate` and `npm run db:generate` | Prisma accepted the schema and emitted the ESM client.                                                                                                                     |
| `npm run db:check`                              | The runtime and direct settings ran PostgreSQL queries against the local application database.                                                                             |
| `npm run db:migrate` and `npm run db:status`    | Applied both migrations locally, confirmed status, and reran deploy successfully.                                                                                          |
| `npm run db:seed`                               | Created an administrator on the first run and confirmed it already existed on the second.                                                                                  |
| `npm run db:seed:demo`                          | Created 27 future demo slots on the first run and zero duplicates on the second.                                                                                           |
| `npm run test`                                  | All 13 checks passed, including the seven Phase 1 HTTP tests and six configuration tests.                                                                                  |
| `npm run test:db`                               | Migrated the isolated local `bookly_test` database and verified the eight database cases. Both concurrent races produced one winner and one database constraint rejection. |
| `npm run dev` and `npm run start`               | Both started with the local PostgreSQL application database. The Vite proxy and compiled frontend served HTTP successfully.                                                |

The local tests targeted a disposable `bookly_test` database. HTTP booking conflict responses belong to the booking feature phase.

The root override and lockfile pin the Prisma CLI’s transitive Effect dependency to 3.22.1. A clean `npm ci` installed the patched version and reported zero vulnerabilities. On npm 11.6.2, a detailed `npm ls effect` still flags the upstream exact version range as invalid. The Prisma CLI, migrations, seeds, and tests ran with the patched installation.

### Phase 2 hosted Neon verification · December 6, 2026

The initial hosted run passed the database, migration, startup, and test checks. The [final verification gate](#phase-2-final-verification-gate--december-6-2026) completes the production seed checks and adds isolated integration coverage.

| Check                                                                                               | Observed result                                                                                                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `neon me`, `neon projects list`, `neon orgs get`                                                    | Neon CLI 9.15.0 authenticated. The linked Bookly project is on the Free plan.                                                                                                                                                                                                                                                                                                                                            |
| `npm run db:check` and read-only connection checks                                                  | The pooled `DATABASE_URL` and direct `DIRECT_DATABASE_URL` reached `production/neondb` on Neon PostgreSQL 18.7. Both client connections verified the server TLS certificate. The URLs are in the ignored root `.env` with file mode `0600`. Exported variables still take precedence.                                                                                                                                    |
| `npm run db:migrate`, `npm run db:status`, repeat deploy                                            | Prisma migrate deploy succeeded, status succeeded, and a second deploy succeeded. `_prisma_migrations` recorded both `20261206000100_initial_schema` and `20261206000200_booking_constraints` as finished and applied.                                                                                                                                                                                                   |
| Read-only PostgreSQL catalog checks                                                                 | Verified all four core tables, three validated foreign keys with `ON DELETE RESTRICT`, four validated CHECK constraints, four primary-key indexes, the unique email index, four lookup indexes, and the `unique_active_booking` index on pending and confirmed bookings. Verified `btree_gist` 1.8, the `no_overlapping_slots` exclusion constraint, and its GiST backing index for half-open intervals on active slots. |
| Test isolation                                                                                      | Created one schema-only branch, `bookly-test`, from `production` and created `bookly_test` with the branch-local `bookly_test_owner` role. `TEST_DATABASE_URL` uses a distinct direct endpoint. The project has two branches and uses Free-plan compute defaults. All destructive test operations targeted `bookly_test`. A read-only check confirmed all four test tables were empty after fixture cleanup.             |
| `npm run test` and `npm run test:db`                                                                | **13 application tests and 8 hosted database tests passed, 21 total.** The database command applied both migrations on the test database. Both concurrent races produced one winner, one matching constraint rejection, and one active row.                                                                                                                                                                              |
| `npm run dev` and `NODE_ENV=production npm run start`                                               | Both started using hosted Neon. Direct development health, Vite-proxied health, compiled production health, and the compiled SPA with an HTML request each returned HTTP 200. The startup path runs `SELECT 1` before listening. A separate database readiness endpoint is unimplemented.                                                                                                                                |
| `npm run db:seed`                                                                                   | Production administrator initialization and repeat verification are pending the four `ADMIN_*` settings in the ignored root `.env`. The isolated Neon administrator tests passed.                                                                                                                                                                                                                                        |
| `npm run db:seed:demo`                                                                              | Skipped on Neon. Production demo data was optional and the local baseline already verified 27 inserts followed by zero duplicates.                                                                                                                                                                                                                                                                                       |
| `npm run db:validate`, `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run build` | Prisma validation, TypeScript, ESLint, Prettier, and the production build passed.                                                                                                                                                                                                                                                                                                                                        |

Neon rejected the explicit suspend timeout on this account. Branch creation succeeded with the default Free-plan compute settings. The production SPA probe used an HTML Accept header, matching browser navigation. The production schema checks were read-only after migration. [Neon Free plan limits](https://neon.com/blog/neon-free-plan-1-gb-per-project)

#### Initial hosted test coverage

| Scenario                                                                                           | Implementation and result                                                                                                                                                                |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Health contract, API errors, unsupported methods, production SPA and static routing                | Automated. Seven HTTP tests passed. Hosted startup was also exercised manually.                                                                                                          |
| Database URL validation, test target isolation, migration URL pairing, Neon TLS options            | Automated. Six configuration tests passed. Hosted endpoints were also verified through TLS connections.                                                                                  |
| Fresh migration, repeat deploy, migration history, and catalog definitions                         | Hosted verification passed through CLI and read-only SQL.                                                                                                                                |
| Four CHECK constraints reject invalid writes                                                       | Automated. Passed on isolated Neon.                                                                                                                                                      |
| Adjacent intervals, inactive overlaps, and service deletion while referenced                       | Automated. Passed on isolated Neon. All three foreign-key definitions were verified via catalog. Direct rejection tests for deleting a user or slot referenced by a booking are missing. |
| Concurrent bookings for the same slot                                                              | Automated database race passed on isolated Neon. One insert succeeded, one failed with Prisma `P2002` on `unique_active_booking`, and one active booking remained.                       |
| Concurrent overlapping active slots                                                                | Automated database race passed on isolated Neon. One insert succeeded, one failed with PostgreSQL `23P01`, and one active slot remained.                                                 |
| Transaction rollback, decimal strings, cancelled booking history, and historical price             | Automated. Both database tests passed on isolated Neon.                                                                                                                                  |
| Administrator bcrypt hash, idempotency, and rejection of customer promotion                        | Automated. Both database tests passed on isolated Neon. Production initialization and repeat verification are pending configuration.                                                     |
| Optional demo seed and repeat                                                                      | Local manual verification passed. Hosted execution skipped. Dedicated automated demo-seed coverage is missing.                                                                           |
| Database readiness endpoint                                                                        | Skipped. The route is unimplemented. The startup connection probe passed.                                                                                                                |
| Concurrent authenticated booking HTTP 201/409, slot API races, and conflicting booking transitions | Missing at the HTTP and application layers. The booking and slot feature phases cover these workflows.                                                                                   |

The Effect override and root lockfile retain `effect@3.22.1`, which fixes GHSA-7589-6fvf-x4pw. `@prisma/config@7.10.1` declares exactly `3.20.0`, so npm 11.6.2 reports `ELSPROBLEMS` and marks the installed version invalid in `npm ls effect`. This exact-pin mismatch carries a compatibility risk for Prisma configuration tooling. Schema validation, generation, migrations, and the test suites passed with the override. The current `npm audit` reported zero known vulnerabilities. [Effect security advisory](https://github.com/Effect-TS/effect/security/advisories/GHSA-7589-6fvf-x4pw) · [Prisma dependency issue](https://github.com/prisma/orm/issues/31125)

### Phase 2 final verification gate · December 6, 2026

**PASS.** All Phase 2 requirements passed. PostgreSQL infrastructure and seeded data are ready for Phase 3.

| Check                                                                                               | Observed result                                                                                                                                                                                                                                                                                                                                                                             |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Root `.env` and administrator settings                                                              | All four `ADMIN_*` entries were present and passed seed validation. The file is ignored, has mode `0600`, and had no differing shell overrides for the verified settings.                                                                                                                                                                                                                   |
| `npm run db:check`, `npm run db:status`, and read-only target checks                                | Both production connections answered queries and Prisma reported successful migration status. The configured direct endpoints matched their respective Neon branches. SQL confirmed `neondb` on `production` and `bookly_test` on `bookly-test`.                                                                                                                                            |
| `npm run db:seed` twice                                                                             | The first run created one account for the configured email with role `ADMIN`. Bcrypt verified the configured password against the stored cost-12 hash. The repeat preserved the account ID, role, exact hash, and administrator count.                                                                                                                                                      |
| `npm run db:seed:demo` twice                                                                        | The first run added three demo services and 27 future slots. Read-only checks verified active services with positive durations and nonnegative prices, valid service references, positive slot intervals matching service durations, unique starts within each service, and no active overlaps or active bookings. The same-UTC-date repeat created zero slots and preserved the demo rows. |
| `npm run test`                                                                                      | **13 passed** across three application test files.                                                                                                                                                                                                                                                                                                                                          |
| `npm run test:db`                                                                                   | **11 passed** on the isolated Neon branch. Added two direct deletion-rejection cases for booked users and booked slots and one deterministic demo seed case covering data validity, availability, and a repeat run. Test migrations succeeded and all four isolated tables were empty after fixture cleanup.                                                                                |
| `npm run db:validate`, `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run build` | All passed.                                                                                                                                                                                                                                                                                                                                                                                 |
| `npm audit` and `npm ls effect --all`                                                               | The audit reported zero known vulnerabilities. The dependency tree still reports `ELSPROBLEMS` for the Prisma exact-version mismatch. The Effect `3.22.1` override and root lockfile were preserved.                                                                                                                                                                                        |

The final suites passed **24 tests total**. Production writes during this gate were limited to the two seed commands. All fixture writes and deletion tests ran on `bookly-test`.

The first database run returned Prisma `P2003` for both deletion attempts, with PostgreSQL SQLSTATE `23001`. The initial assertions expected `23503`. The final tests assert `P2003` and the exact foreign-key constraint name, and verify the booking still references both parents.

Final QA should recheck the Prisma dependency warning and verify any upstream upgrade with a clean install, schema validation, client generation, migrations, seeds, and the isolated database suite. Demo slot availability changes with time and bookings. The startup database probe is implemented. The health route reports process liveness. Authentication, booking and slot APIs, HTTP concurrency cases, and public deployment remain in later phases.

### Phase 3 verification · December 6, 2026

#### Implementation and architecture

Registration creates a customer account using the normalized email and a bcrypt cost-12 hash. Login returns a public user profile and sets the one-hour session cookie. The current-user endpoint retrieves the persisted account. Logout clears the cookie and accepts missing, invalid, and expired cookies.

The composition root injects the transaction-compatible Prisma user repository, bcrypt strategy and JWT adapter into `AuthService`. The service owns authentication workflows and depends on small interfaces. `AuthController` owns HTTP serialization and cookies. The repository narrows database error translation to `users_email_key` and the integration suite exercises that conflict independently of the preliminary lookup. This keeps the authentication workflow testable with injected doubles and lets the same repository operate on the managed client or a transaction client. The initial administrator seed shares the production bcrypt implementation.

```text
packages/shared/src/index.ts              Shared DTOs, strict Zod schemas, and API envelope
apps/server/src/
  app.ts, server.ts                      App factory and runtime lifecycle
  config/auth.ts                         Runtime auth and request-protection configuration
  container/index.ts                     Manual dependency composition
  core/errors/, interfaces/, types/       Safe errors, auth ports, and typed request identity
  infrastructure/security/               Bcrypt and HS256 adapters
  middlewares/                            Authentication, RBAC, Origin, JSON, rate limits, errors
  modules/auth/application/              AuthService
  modules/auth/presentation/             Controller and routes
  modules/users/domain/                  Internal user types and repository port
  modules/users/infrastructure/          Prisma user repository
apps/server/tests/
  auth-service.test.ts                   Isolated use cases
  auth-security.test.ts                  Validation, environment, bcrypt, and JWT unit tests
  auth-http.test.ts                       Offline HTTP security and middleware
  database/auth.test.ts                   Supertest backed by isolated Neon PostgreSQL
```

The server workspace added `jsonwebtoken@9.0.3`, `cookie-parser@1.4.7`, and `express-rate-limit@8.7.5`, plus `@types/jsonwebtoken@9.0.10` and `@types/cookie-parser@1.4.10`. The root workspace lockfile and Prisma 7.10.1 remained in place.

The [README authentication reference](../README.md#authentication) covers endpoint contracts, HTTP errors, the request sequence, cookie settings and environment variables. JWT verification checks HS256, issuer, audience, UUID subject, role, and a one-hour lifetime. Authorization uses the database role. JSON mutations are validated before the controller runs. The exact configured Origin is required on every implemented mutation, and the cookie is HttpOnly and SameSite=Lax with Secure enabled in production. The in-memory API and login/register budgets are independent. Trusting one forwarding hop is opt-in for a verified proxy topology.

#### Verification commands and observations

| `npm run test:db` | Test migrations succeeded. The serial rerun passed all 21 cases across two files. A read-only query confirmed all four tables on `bookly_test` were empty after cleanup. |

#### Deployment-mode smoke checks

| Command                                                                      | Result                                                                                                                                          |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run db:generate`, `npm run db:validate`                                 | Prisma client generated and schema validated.                                                                                                   |
| `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run build` | TypeScript, ESLint, Prettier and production build passed.                                                                                       |
| `npm run test`                                                               | 62 passed across six files without PostgreSQL. Supertest opened temporary listeners.                                                            |
| `npm run db:status`                                                          | Production migration status succeeded on the configured direct connection.                                                                      |
| `npm audit`, `npm ls effect --all`                                           | The audit reported zero known vulnerabilities. Prisma's exact Effect pin still triggers `ELSPROBLEMS`. The security override remains at 3.22.1. |
| `git check-ignore .env .env.local`, `git ls-files -- .env .env.local`        | Both paths are ignored. Neither file is tracked.                                                                                                |

| Command                             | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run dev`                       | Started locally against the existing production database. Direct and Vite-proxied health returned 200. The existing administrator signed in, retrieved the current profile, and signed out through Vite.                                                                                                                                                                                                                                                                       |
| `NODE_ENV=production npm run start` | The compiled server started against production data with an HTTPS Origin supplied to the process. Health and nested SPA navigation returned 200. An unknown API route returned a JSON 404. The existing administrator completed login, current-user lookup, and logout. The loopback HTTP probe inspected Secure, HttpOnly, SameSite=Lax, host-only scope, path, lifetime and clearing attributes. A separate startup with an empty JWT secret exited safely before listening. |
| Read-only production snapshots      | All rows in the four production tables matched before and after the smoke checks, including the three demo services and 27 demo slots.                                                                                                                                                                                                                                                                                                                                         |

The first sandboxed Supertest run failed to bind loopback with `EPERM`. With network and listener access, all offline tests passed. The first hosted run passed all 10 auth cases. An interrupted PostgreSQL connection caused three failures in the original suite and left two fixture users and one fixture service. A read-only check matched all three rows to recent baseline fixture signatures on `bookly_test`. Cleanup deleted those exact rows. Hosted test files now run serially to reduce pool contention, while concurrency cases still race within a file. TypeScript checks also caught the shared web encoding type declaration and JWT test fixture typing. Those checks passed after correction.

#### Test totals

| Suite                                                     | Baseline | Added in Phase 3 | Passing |
| --------------------------------------------------------- | -------: | ---------------: | ------: |
| Offline unit tests                                        |        6 |               39 |      45 |
| Offline HTTP and middleware tests                         |        7 |               10 |      17 |
| Hosted PostgreSQL constraint, transaction, and seed tests |       11 |                0 |      11 |
| Hosted HTTP authentication and repository tests           |        0 |               10 |      10 |
| **Total**                                                 |   **24** |           **59** |  **83** |

Hosted authentication coverage includes case-normalized registration, parallel duplicate requests, the unique-constraint error, administrator and customer login, public response fields, a browser-style logout, expired and invalid tokens, administrator route access, stale roles, and cross-origin rejection.

#### Limits and Phase 4 readiness

Stateless logout clears the browser cookie. A copied token can be used until expiration while its account exists. Registration conflicts disclose that an email is registered by design. The limits are per IP and per process, and multiple instances would need a shared store. Deployed HTTPS and Render forwarding behavior remain for deployment QA. Swagger is also planned for final QA. The development Origin default uses the existing Vite loopback address `127.0.0.1`. Unknown API routes retain the verified Phase 1 code `NOT_FOUND`. The centralized error hierarchy also provides `RESOURCE_NOT_FOUND` for resource lookups.

Phase 4 can reuse authentication, persisted-role authorization, validation and Origin protection. The verification gate ends with Phase 3.

## Phase 4 verification

### Implementation and architecture

```text
packages/shared/src/scheduling.ts                       Scheduling DTOs and strict Zod contracts
apps/server/src/modules/services/{domain,application,presentation}
apps/server/src/modules/slots/{domain,application,presentation}
apps/server/src/core/interfaces/{Clock,IUnitOfWork}.ts  Clock and transaction ports
apps/server/src/infrastructure/database/                Shared Prisma repositories and Unit of Work
apps/server/src/container/                              Constructor wiring and scheduling routes
apps/server/tests/scheduling.test.ts                     Shared schema and application tests
apps/server/tests/database/scheduling.test.ts            Hosted HTTP and concurrency tests
```

`ServiceService` controls public visibility and service lifecycle. `SlotService` owns scheduling workflows and uses small domain functions for future starts and interval calculation. Controllers validate and serialize transport data. Constructor injection lets application tests supply a clock, repository doubles, and a Unit of Work. The composition root wires the same repository implementations to the managed Prisma client for queries and the transaction client for writes. The feature interfaces keep Prisma types out of application code, and the application services retain no request state.

The [README scheduling reference](../README.md#services-and-time-slots) lists all 11 routes, success statuses, error responses, request examples, validation bounds, and shared response shapes. Strict schemas reject unknown fields, immutable identifiers in bodies, timezone-less instants, out-of-range prices and durations, and empty patches. Mutations require authentication, the database-backed administrator role, and a trusted Origin. The existing API rate limiter and configured JSON body limit apply. Admin reads require the administrator role, and slot responses omit customer and booking identifiers.

Shared exports include `ServiceDTO`, `CreateServiceDTO`, `UpdateServiceDTO`, `TimeSlotDTO`, `AvailableSlotDTO`, `AdminTimeSlotDTO`, `CreateTimeSlotDTO`, `UpdateTimeSlotDTO`, `DateRangeQueryDTO`, `AdminSlotQueryDTO`, `PaginationQueryDTO`, and `PaginatedDTO`. The corresponding schemas validate service and slot writes, UUID parameters, time ranges, and pagination and filter values.

### Data and concurrency

Service updates and soft deactivation lock the service before writing. Slot creation takes the same lock before reading duration or activity. Slot updates locate the immutable parent, then lock the service and slot in that order before reading active and historical bookings. Future booking writers must use the same Service → TimeSlot → Booking order. Each mutation uses a single Read Committed transaction. Changing service duration leaves stored slot intervals intact. Changing service price leaves booking price snapshots intact. Deactivating a service preserves existing bookings and slot rows. Slot rescheduling is blocked by all booking history, and direct slot deactivation is blocked by pending or confirmed bookings.

Public queries filter slot activity, service activity, start time, and active bookings in PostgreSQL. The public and administrative availability predicates use the same pending/confirmed status filter. Administrative slot results select only the information needed for service labels, history, and availability flags. They use stable start/ID ordering and bounded pages. Both date filters use inclusive lower and exclusive upper start-time bounds. Slot intervals use the same half-open form for overlap. Offsets are parsed into absolute times and API responses serialize to UTC. The database stores milliseconds, and service durations are applied as elapsed minutes.

PostgreSQL's existing GiST exclusion constraint remains authoritative. The original database race now asserts that the translated error retains the installed driver's `meta.driverAdapterError.cause.originalCode` of `23P01`. The HTTP race asserts that only the safe `SLOT_OVERLAP` code and message reach clients. A Prisma write conflict or deadlock (`P2034`) maps to `CONCURRENT_MODIFICATION`. Unexpected errors retain the generic 500 response. The code performs no automatic write retries. Schema and migrations were preserved.

### Production and local verification

| Command or check                                                             | Result                                                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run db:generate`, `npm run db:validate`                                 | Prisma Client 7.10.1 generated and schema validated.                                                                                                                                                                                                                                                                       |
| `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run build` | Passed.                                                                                                                                                                                                                                                                                                                    |
| `npm run test`                                                               | 97 passed across seven files. Includes 80 unit/schema tests and 17 offline HTTP tests. Supertest ran with permission to bind loopback.                                                                                                                                                                                     |
| `npm run db:status`                                                          | Migration status passed on the configured direct production connection. The first sandboxed attempt encountered a blocked tsx IPC socket.                                                                                                                                                                                  |
| `npm run dev` and loopback HTTP smoke                                        | Verified startup and Vite proxying, health, public service details and availability, and administrator login, profile, service list, slot list and logout.                                                                                                                                                                 |
| `NODE_ENV=production npm run start` and loopback HTTP smoke                  | Verified compiled startup, health, nested SPA routing, JSON 404 for unknown API routes, and the same authentication and service/slot reads. The session cookie included Secure, HttpOnly and SameSite=Lax. Three active services, 27 bookable slots in the 30-day query window, and 27 administrative slots were observed. |
| Production snapshots and catalog                                             | Row digests for users, services, time slots and bookings matched before and after both smokes. Verified the slot interval CHECK, GiST exclusion constraint and partial unique booking index. The smoke query casts the PostgreSQL catalog `char` type to text for Prisma.                                                  |

### Isolated PostgreSQL and HTTP verification

`npm run test:db` deploys existing migrations to the guarded `TEST_DATABASE_URL` and runs hosted test files serially. The new suite also checks `current_database()` before inserting fixtures and scopes cleanup to its unique run prefix. HTTP concurrency cases send both requests simultaneously within a single test. The first run passed 28 of 30 cases, including the concurrency cases. Two multi-request scenarios hit their 30-second test deadlines without an assertion or connection error. With a 90-second deadline for multi-request scenarios, the serial rerun passed all 30.

| Race                                                | Result                                                                                                                               |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Overlapping slot POST requests for the same service | One 201, one 409 `SLOT_OVERLAP`, exactly one stored active slot.                                                                     |
| Adjacent slot POST requests for the same service    | Two 201 responses and two stored active intervals sharing a boundary.                                                                |
| Slot creation versus service deactivation           | Passed the valid-order assertion. The service ended inactive, and a new slot persisted only when its creation preceded deactivation. |
| Slot creation versus service duration update        | Passed the valid-order assertion. The racing slot used one committed duration, and a subsequent slot used the updated duration.      |

| Suite                          | Baseline |  Added |  Passed |
| ------------------------------ | -------: | -----: | ------: |
| Offline unit and schema        |       45 |     35 |      80 |
| Offline HTTP                   |       17 |      0 |      17 |
| Hosted PostgreSQL regression   |       11 |      0 |      11 |
| Hosted HTTP authentication     |       10 |      0 |      10 |
| Hosted HTTP services and slots |        0 |      9 |       9 |
| **Total**                      |   **83** | **44** | **127** |

The 19 hosted HTTP cases are included in the 30 PostgreSQL-backed cases. All test mutations used `bookly_test`. A separate read-only query after the serial suite confirmed zero users, services, slots, and bookings on the isolated database. The production smoke exercised session endpoints and read-only scheduling requests. The environment files are ignored and neither is tracked.

### Implementation choices and remaining scope

The phase specifies the API behavior and leaves validation ceilings and pagination response details open. Phase 4 uses a 1,440-minute duration ceiling, a 31-day query limit, millisecond precision, and bounded page/pageSize pagination with `hasNextPage`. Service lists use name/ID ordering and slot lists use start/ID ordering. The original specification is unchanged.

Availability is informational. Phase 5 owns transactional booking availability rechecks, booking HTTP endpoints, state transitions, dashboard statistics, and the real PostgreSQL HTTP double-booking race. Deployed HTTPS, Render forwarding behavior, and Swagger remain final QA items. The documented Prisma Effect override stays in place.

## Phase 5 verification

The booking API replaces the informational availability check with a transactional reservation at write time. Customer history and cancellation, administrator management, and the dashboard use the existing session, persisted-role checks, Origin protection, JSON body limits, rate limits, and response envelope.

### Code and responsibilities

| Location                                                                               | Responsibility                                                                                                           |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `packages/shared/src/bookings.ts`                                                      | Booking status, customer and admin DTOs, dashboard DTO, and strict creation, transition, and list schemas                |
| `apps/server/src/modules/bookings/domain/`                                             | Encapsulated `Booking` state machine, domain errors, and booking repository contract                                     |
| `apps/server/src/modules/bookings/application/BookingService.ts`                       | Authorization, ownership, transaction orchestration, and DTO projection                                                  |
| `apps/server/src/infrastructure/database/repositories.ts`                              | Explicit selections, database filters and pagination, locking, and constraint handling in the existing Prisma repository |
| `apps/server/src/modules/dashboard/`                                                   | Constructor-injected dashboard query, PostgreSQL aggregation adapter, DTO mapping, and HTTP controller                   |
| `apps/server/src/container/bookingRoutes.ts`                                           | Route registration and access middleware for the seven endpoints                                                         |
| `apps/server/tests/bookings.test.ts` and `apps/server/tests/database/bookings.test.ts` | Deterministic unit, schema, and adapter checks plus real HTTP, PostgreSQL, and concurrency cases                         |

The entity keeps its mutable transition state private, stores supplied timestamps as numeric instants, and returns a fresh cancellation date. It owns state and time rules. The application service owns actor policy and delegates persistence to repository interfaces. Constructor injection lets tests exercise those rules with deterministic clocks and transaction doubles. The composition root supplies the managed database adapter. The HTTP controllers parse transport input and map application results to the existing response envelope. The entity depends on shared status and role contracts.

```mermaid
stateDiagram-v2
    [*] --> PENDING
    PENDING --> CONFIRMED: Admin before start
    PENDING --> CANCELLED: Admin anytime or owner before start
    CONFIRMED --> CANCELLED: Admin anytime or owner before start
    CONFIRMED --> COMPLETED: Admin at or after end
    CANCELLED --> [*]
    COMPLETED --> [*]
```

At the start instant, confirmation and customer cancellation are closed. Completion opens at the end instant. A legacy cancelled row with a missing cancellation timestamp remains terminal and retains its stored value. Every application cancellation sets the timestamp.

### Transactions and aggregation

```mermaid
sequenceDiagram
    participant C as Customer
    participant B as Booking service
    participant D as PostgreSQL transaction
    C->>B: POST bookings with slotId
    B->>D: Begin Read Committed and discover the slot's service
    B->>D: Lock Service then TimeSlot and read current values
    B->>D: Check active booking and insert PENDING with captured price
    alt Eligible slot and successful insert
        D-->>B: Commit
        B-->>C: 201 with customer booking DTO
    else Rejected or failed write
        D-->>B: Roll back
        B-->>C: Safe error response
    end
```

A creation transaction uses one client for all three repositories. Service locking coordinates price changes and soft deactivation. Slot locking coordinates deactivation, rescheduling, and active-booking checks. The preliminary parent lookup acquires no lock and the use case rechecks the relationship after locking. The partial unique index `unique_active_booking` remains the final authority across processes. The booking adapter maps Prisma `P2002` only when the PostgreSQL adapter identifies that index. Other integrity errors and database outages flow to centralized handling.

Transitions acquire the service and slot, then lock and re-read the booking. Owner checks are applied during lookup and revalidated under lock. The write changes only status, cancellation timestamp, and Prisma's update timestamp. If confirmation wins a race with cancellation, both transitions may succeed and cancellation is final. If cancellation wins, confirmation conflicts. Duplicate confirmations and cancellations can each succeed only once.

The administrator dashboard reads grouped status counts and the active-service count in one PostgreSQL statement, so every count uses the same snapshot. Missing groups become zero and the total is derived from the returned status counts. See the [booking API reference](../README.md#bookings-and-administrator-dashboard) for routes, filters, DTO fields, examples, and errors.

### Executed checks

| Check                                                                                | Observed result                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run db:generate` and `npm run db:validate`                                      | Prisma Client 7.10.1 generated and the schema validated.                                                                                                                                                                                                                                                                                                                                                            |
| `npm run typecheck`, `npm run lint`, `npm run format:check`, and `npm run build`     | Passed across the workspaces.                                                                                                                                                                                                                                                                                                                                                                                       |
| `npm run test`                                                                       | 159 passed across eight files.                                                                                                                                                                                                                                                                                                                                                                                      |
| `npm run test:db`                                                                    | Migrations deployed successfully to the guarded test target. The serial run passed all 41 PostgreSQL cases.                                                                                                                                                                                                                                                                                                         |
| `npx vitest run --no-file-parallelism apps/server/tests/database/bookings.test.ts`   | All 11 hosted booking cases passed again with the final single-statement dashboard query. A read-only query confirmed zero users, services, slots, and bookings on `bookly_test` after cleanup. The pagination case also passed independently with the `-t` filter, followed by another successful cleanup check.                                                                                                   |
| `npm run db:status`                                                                  | Passed using the configured direct production connection.                                                                                                                                                                                                                                                                                                                                                           |
| `npm run dev` and `NODE_ENV=production npm run start`                                | Both started with the existing production configuration. Vite proxy and compiled API reads exercised health, administrator login, current user, booking list, dashboard, public services and availability, and logout. Both modes returned the JSON 404 for an unknown API route. Compiled startup served the SPA on nested HTML navigation. Production-mode authentication set Secure, HttpOnly, and SameSite=Lax. |
| Read-only production snapshots and constraint inspection                             | Before and after row digests matched for users, services, slots, and bookings. All four CHECK constraints, the active-slot exclusion constraint, and the partial unique booking index were present. The production reads observed three active services, 27 available slots in the 30-day window, and zero bookings.                                                                                                |
| `git check-ignore .env .env.local .neon` and `git ls-files -- .env .env.local .neon` | Local configuration and Neon CLI state are ignored. The tracked-file check returned no paths.                                                                                                                                                                                                                                                                                                                       |

The managed sandbox denied the tsx IPC listener on the first database test attempt. Network and loopback execution allowed the guarded migration and suite to run. TypeScript caught that a Vitest mock erased the generic Unit of Work return type. A typed transaction double with a separate spy preserves the method contract. The first temporary production snapshot probe timed out acquiring a cold connection. The retry increased the acquisition window only for that probe. Production HTTP handling and the existing booking transaction deadlines retained their configured values. Multi-request hosted cases use 90-second Vitest test deadlines.

| Suite                                         | Baseline |  Added | Passing |
| --------------------------------------------- | -------: | -----: | ------: |
| Offline unit, schema, and adapter             |       80 |     62 |     142 |
| Offline HTTP                                  |       17 |      0 |      17 |
| PostgreSQL regression                         |       11 |      0 |      11 |
| PostgreSQL-backed HTTP authentication         |       10 |      0 |      10 |
| PostgreSQL-backed HTTP services and slots     |        9 |      0 |       9 |
| PostgreSQL-backed HTTP bookings and dashboard |        0 |     11 |      11 |
| **Total**                                     |  **127** | **73** | **200** |

Hosted HTTP tests are included in the PostgreSQL total. The 47 HTTP cases consist of 17 offline and 30 hosted cases.

### PostgreSQL concurrency results

| Concurrent HTTP operations                | Verified outcome                                                                                                                                                                                                                                                                                                    |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Two authenticated customers book one slot | Exactly one 201, one 409 `SLOT_ALREADY_BOOKED`, and one persisted active booking with the winning customer and correct price. Pending and confirmed status each blocked public availability. The owner cancelled, the slot reappeared, and the second customer booked it. The cancelled record remained accessible. |
| Creation and service deactivation         | The final service was inactive. The booking persisted if creation succeeded, or creation returned `SERVICE_INACTIVE` when deactivation won.                                                                                                                                                                         |
| Creation and slot deactivation            | Exactly one write succeeded. The other request returned `SLOT_INACTIVE` or `SLOT_HAS_BOOKINGS` as appropriate. Stored slot activity and booking presence agreed.                                                                                                                                                    |
| Creation and service price update         | Both writes succeeded. The stored booking price matched the returned price and corresponded to one serialized order.                                                                                                                                                                                                |
| Two confirmations                         | One 200 and one 409 `INVALID_BOOKING_TRANSITION`. The persisted state was confirmed.                                                                                                                                                                                                                                |
| Two cancellations                         | One 200 and one 409 `INVALID_BOOKING_TRANSITION`. One cancellation timestamp persisted.                                                                                                                                                                                                                             |
| Confirmation and cancellation             | Cancellation succeeded and was final. Confirmation was allowed to succeed only if serialized before cancellation.                                                                                                                                                                                                   |
| Creation and slot rescheduling            | The returned appointment matched the stored interval. Rescheduling succeeded before creation or returned `SLOT_HAS_BOOKINGS` after it.                                                                                                                                                                              |

The database regression race also exercised the partial unique index directly and verified the translated `SLOT_ALREADY_BOOKED` wraps Prisma `P2002` with the expected index. Adapter tests cover unrelated unique constraints and unexpected errors. The existing rollback regression forces an abort after a repository inserts a booking and confirms the slot and booking writes roll back. Hosted HTTP tests check failed operations for unchanged booking state or zero inserted rows.

### API choices and remaining QA

Booking lists accept `limit` and use the existing `PaginatedDTO` response with `pageSize` and `hasNextPage`. Admin date filters use appointment start instants. An admin detail or cancellation response includes the safe customer projection. Completion opens exactly at the end time as specified in the Phase 5 brief. The original specification, Prisma schema, migrations and the Effect override are preserved. OpenAPI and Swagger completion, external Render HTTPS and proxy verification, and the documented Prisma dependency warning remain final QA items. The shared contracts are available for Phase 6 React and RTK Query integration.

## Phase 6 and 7 verification

**PASS.** Verified December 7, 2026.

The React application covers the public catalog and service details, registration and sign-in, customer appointment selection and history, and the administrator dashboard, catalog, schedule and bookings. `/forbidden` and the fallback route handle unavailable navigation. The route map and workflows are in the [README](../README.md#using-bookly).

| Area                   | Implementation                                                                                                                                                                                                                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Store and API          | `app/store.ts` owns the typed store and listener setup. Features inject endpoints into one RTK Query API with relative `/api/v1` requests. Booking pagination sends `limit`; slot pagination sends `pageSize`. Both read `pageSize` and `hasNextPage` from the shared response.                                                      |
| Session                | `/auth/me` supplies the user and role after sign-in and distinguishes a 401 guest from a network failure. Account changes and successful logout clear cached private data and draft selections. Guest and role guards preserve supported customer destinations and use the existing cookie and Origin enforcement.                   |
| Booking                | The draft contains serializable selections. Booking creation sends only the slot ID. The confirmation shows the returned status and booked price. A stale slot conflict clears the selection and refetches the same date.                                                                                                            |
| Cache                  | List and detail tags track services and bookings. Slot availability is keyed by service. Booking writes refresh booking records and lists, availability, and dashboard counts. Activity changes refresh scheduling data where applicable.                                                                                            |
| Forms and presentation | React Hook Form uses shared Zod validation, local Yerevan date and time inputs, and backend field errors. Shared Tailwind styles, CSS tokens, Lucide icons, native dialogs, and contained tables support touch and keyboard interaction. The UI formats decimal strings as AMD without using number conversion in mutation payloads. |
| Time                   | The browser projects absolute instants into Asia/Yerevan through Intl. Civil date and time inputs are converted to UTC and day ranges end at the next Yerevan midnight. Administrator date filters use appointment start time.                                                                                                       |

The requested client packages were already present in the workspace at the start of this pass. Runtime dependencies are Redux Toolkit, React Redux, React Router DOM, React Hook Form, Hook Form Resolvers, and Lucide React, alongside React, Zod, Tailwind, and the shared workspace. Tests use Vitest, Testing Library React, user-event, jest-dom and jsdom. Chrome verification used a temporary Playwright CLI installation outside the repository.

### Regression and verification

| Command or check                                                             | Observed result                                                                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run db:generate`, `npm run db:validate`                                 | Prisma Client generated and the schema validated.                                                                                                                                                                                                                                        |
| `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run build` | Passed. The production build loads authentication and administrator pages on demand.                                                                                                                                                                                                     |
| `npm run test:client`                                                        | 18 passed in the focused frontend suite, which uses mocked HTTP responses and a jsdom dialog shim.                                                                                                                                                                                       |
| `npm run test`                                                               | 177 passed, comprising 142 backend unit, schema and adapter cases, 17 offline HTTP cases, and the same 18 frontend cases.                                                                                                                                                                |
| `npm run test:db`                                                            | All 41 cases passed in the serial hosted run against the guarded `bookly_test` database. This includes 11 database regressions and 30 hosted HTTP tests.                                                                                                                                 |
| Local compiled production browser smoke                                      | Express served the landing page and assets. Catalog and detail navigation, nested reload, administrator sign-in, dashboard, all three admin lists, and logout passed over local HTTPS. Health returned OK and the unknown API request returned JSON 404 even with an HTML Accept header. |
| Production database reads                                                    | Three active services and 27 future slots were visible. The before and after row digests for users, services, slots and bookings matched. Browser login and logout used the existing production administrator account.                                                                   |

The initial managed-sandbox attempts could not open the tsx IPC socket or the HTTP test listeners. Subsequent runs used approved network and loopback access. Browser mutation QA uses only the isolated database. The production smoke uses a local TLS endpoint, while public HTTPS and Render forwarding behavior remain Phase 8 checks.

The distinct automated total is **218 passing tests**. The 18 frontend tests are counted once, and repeat runs in different timezones do not add distinct cases. The five draft and formatting checks also passed under `America/Los_Angeles` and `Pacific/Auckland`. A scan of the built client found none of the configured database URLs, JWT secret or administrator password. Git ignored the local environment and Neon metadata.

Login explicitly revalidates the browser session after a successful credential exchange. The store centralizes cleanup on successful logout. The booking confirmation prevents stale or elapsed slots from being resubmitted, and history labels include both dates when an appointment crosses Yerevan midnight. Splitting authentication and administrator code reduced the main production chunk from 542.21 kB to 484.27 kB minified and removed the Vite chunk size warning.

### Browser workflows

Headless Chrome ran with real API requests and the guarded isolated PostgreSQL database. The administrator signed in, opened the dashboard, created and edited a service and slot, and deactivated and reactivated both. Separate customer sessions browsed the catalog, registered, signed in, selected a Yerevan date and time, and submitted the same slot. The first response reported Pending with the captured price. The stale second request received `SLOT_ALREADY_BOOKED` and the UI refreshed availability. Cancellation returned the slot to availability. A subsequent booking appeared as Confirmed in customer history after the administrator confirmed it. Administrator cancellation refreshed the list and dashboard totals.

Guest redirects, customer access restrictions, protected reload, logout and switching roles in the same browser context passed. Switching to a separate customer showed that account's empty history. Chrome checked public, authentication, customer, and administrator pages at 390, 768, 1280, and 1440 pixels for page overflow and opened both mobile menus. The browser fixtures were removed and the isolated database returned to its original row counts. The verification script scopes status selectors to displayed badges and compares dashboard totals against existing test rows.

Production availability was checked through the public API. Browser mutation QA exercised administrator confirmation and cancellation. Completion timing was covered by the backend regression suite. Public deployment, external HTTPS, Render proxy settings, Swagger, and the documented Prisma Effect dependency warning remain Phase 8 work.

### Phase 8 verification · December 7, 2026

Phase 8 adds OpenAPI 3.1 for the 22 business operations and health, the same-origin Swagger UI, a Render Free Blueprint, and the final submission documentation. Previous API and frontend behavior is preserved. The Blueprint uses Ohio to match the existing Neon production endpoint. PostgreSQL migrations and the isolated test database are separate from the Render service. The application uses Render's documented external HTTPS URL as its default trusted Origin and an explicit `APP_ORIGIN` takes precedence.

| Command or check                                                     | Observed result                                                                                                                                                                                                                                                                                                                                                          |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Node and npm                                                         | Verified the official macOS ARM64 Node 24.23.0 archive's SHA-256 checksum and used its npm 11.21.3 for the final gate.                                                                                                                                                                                                                                                   |
| `npm ci --include=dev`, `npm run db:generate`, `npm run db:validate` | Clean install, Prisma Client generation, and schema validation passed.                                                                                                                                                                                                                                                                                                   |
| `npm run typecheck`, `npm run lint`, `npm run format:check`          | All passed.                                                                                                                                                                                                                                                                                                                                                              |
| `npm run test`                                                       | 181 passed across 11 files. This includes 163 offline backend cases and 18 frontend cases. Four new regressions exercise route coverage, Swagger assets and CSP, Origin checks, and Render rate-limit client identification.                                                                                                                                             |
| `npm run test:client`                                                | All 18 frontend cases passed on a focused repeat. They are included in the main test count.                                                                                                                                                                                                                                                                              |
| `npm run test:db`                                                    | The guarded test migration succeeded and all 41 PostgreSQL tests passed serially across four files. Including the offline backend and frontend suites, 222 distinct tests passed.                                                                                                                                                                                        |
| Isolated fixture cleanup                                             | Test suite cleanup assertions passed. A separate zero-row probe found pre-existing records in the isolated branch. A read-only audit found zero rows from this run across all four tables. The older 14 users, 15 services, 15 slots, and 4 bookings were preserved.                                                                                                     |
| `npm run build`                                                      | Shared package, Prisma Client, Express, and the React bundle compiled. The exact Render build command also passed with `NODE_ENV=production` in a clean copy with no local .env or runtime credentials. Startup in that copy exited 1 with a sanitized missing-DATABASE_URL message.                                                                                     |
| Compiled production smoke                                            | Chrome loaded the public landing, catalog, service details, login and registration pages. The existing administrator signed in, loaded the dashboard and management lists, and signed out. Nested reloads, CSS and JavaScript assets, health and JSON API 404 worked. The production session cookie was Secure, HttpOnly, and SameSite=Lax.                              |
| Swagger UI and OpenAPI JSON                                          | The compiled application served both over local HTTPS. The OpenAPI 3.1 document passed independent schema validation. A Swagger request used the browser-managed session to read the current administrator. Swagger logout sent the matching Origin and cleared the cookie. An untrusted Origin received 403, and unauthenticated administrator API access received 401. |
| Production process lifecycle                                         | The exact `npm run start` command served health, Swagger, and nested SPA routes. The server bound to 0.0.0.0 on the supplied PORT. The HTTPS smoke used a local edge proxy. The compiled process handled SIGTERM and exited 0. Before-and-after digests of all four production tables matched.                                                                           |
| Render Blueprint JSON Schema                                         | `render.yaml` validated against Render's official published schema. No resources were provisioned.                                                                                                                                                                                                                                                                       |
| `npm run db:status` and `npm run db:check`                           | Production migration status succeeded. The pooled runtime and direct migration connections answered queries.                                                                                                                                                                                                                                                             |
| Production catalog and constraints                                   | A read-only query verified the existing administrator, 3 active services, 27 future bookable slots, four validated CHECK constraints, the GiST exclusion constraint, and the partial unique index. Production demo and administrator seed commands were not run.                                                                                                         |
| Secret scan                                                          | The publication candidates and compiled client files contained no matches for configured credentials or the common secret formats checked. Git began with no commits to scan. Local environments, Neon metadata, dependencies, coverage, logs, and generated output are ignored.                                                                                         |

The security review confirmed HS256 signing and the explicit verification allowlist, issuer and audience checks, one-hour token and cookie lifetime, host-only HttpOnly/SameSite=Lax cookies with Secure in production, and consistent cookie clearing. Mutations use exact Origin matching, bounded uncompressed JSON where a body is expected, strict Zod schemas, and explicit field mapping. The API reloads the role from PostgreSQL, filters customer bookings by owner, and assigns only CUSTOMER at registration. bcrypt uses cost 12 with a 72-byte cap. The database adapter enables certificate verification for Neon, lock queries are parameterized, and centralized errors redact unexpected infrastructure details. The frontend resets cached API state and draft state on logout.

Render Free ingress uses one trusted immediate Express proxy. Bookly uses a validated `CF-Connecting-IP` for the independent API and login rate limits and falls back to the socket address if the header is absent or invalid. The local regression verifies that varying the forwarding chain does not change the trusted edge IP's rate-limit bucket. Request-scheme forwarding and edge-header rewriting still require verification at the actual Render URL. Cookie security and Origin authorization depend on production configuration and exact Origin matching. [Render edge header behavior](https://render.com/articles/host-pocketbase-on-render) · [Render Free private network behavior](https://render.com/docs/private-network)

The full and production-only npm audits reported zero vulnerabilities. Registry metadata identified Prisma CLI and Config 7.10.1 as the latest compatible stable releases. The Prisma CLI `latest` tag pointed at an 8.0 release candidate. Prisma Config 7.10.1 declares Effect exactly at 3.20.0. The scoped override retains patched Effect 3.22.1 and did not change any Prisma package versions. `npm ls effect --all` still reports `ELSPROBLEMS` because npm hoists this Effect 3 package alongside the client resolver's unused optional Effect 4 peer. npm 11.21.3 also reported its install-script allowlist notices for Prisma, bcrypt, esbuild, fsevents and Swagger UI's Scarf dependency. Installation and build completed. [Effect advisory](https://github.com/Effect-TS/effect/security/advisories/GHSA-7589-6fvf-x4pw) · [Prisma dependency issue](https://github.com/prisma/orm/issues/31125)

Public verification remains gated on GitHub and Render account access. GitHub CLI reported an invalid credential and there was no configured remote. Publish the reviewed repository, connect the Blueprint in Render, supply the pooled `DATABASE_URL` and production `JWT_SECRET` there, and use the assigned URL for the public acceptance checks. Review [deployment instructions](../README.md#deploying-to-render-and-neon).
