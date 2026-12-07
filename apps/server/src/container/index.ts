import type { readAuthConfig } from "../config/auth.js";
import { createDatabaseClient } from "../config/database.js";
import type { Clock } from "../core/interfaces/Clock.js";
import {
  PrismaBookingRepository,
  PrismaServiceRepository,
  PrismaSlotRepository,
} from "../infrastructure/database/repositories.js";
import { PrismaUnitOfWork } from "../infrastructure/database/PrismaUnitOfWork.js";
import { BcryptPasswordHasher } from "../infrastructure/security/BcryptPasswordHasher.js";
import {
  JWT_LIFETIME_SECONDS,
  JwtTokenService,
} from "../infrastructure/security/JwtTokenService.js";
import { authenticate } from "../middlewares/authenticate.js";
import { AuthService } from "../modules/auth/application/AuthService.js";
import { AuthController, SESSION_COOKIE } from "../modules/auth/presentation/AuthController.js";
import { createAuthRouter } from "../modules/auth/presentation/auth.routes.js";
import { BookingService } from "../modules/bookings/application/BookingService.js";
import { BookingController } from "../modules/bookings/presentation/BookingController.js";
import { DashboardService } from "../modules/dashboard/application/DashboardService.js";
import { PrismaDashboardQuery } from "../modules/dashboard/infrastructure/PrismaDashboardQuery.js";
import { DashboardController } from "../modules/dashboard/presentation/DashboardController.js";
import { createBookingRouter } from "./bookingRoutes.js";
import { ServiceService } from "../modules/services/application/ServiceService.js";
import { ServiceController } from "../modules/services/presentation/ServiceController.js";
import { SlotService } from "../modules/slots/application/SlotService.js";
import { SlotController } from "../modules/slots/presentation/SlotController.js";
import { createSchedulingRouter } from "./schedulingRoutes.js";
import { PrismaUserRepository } from "../modules/users/infrastructure/PrismaUserRepository.js";

// Precomputed cost-12 hash of a random value for unknown-account comparisons.
const dummyPasswordHash = "$2b$12$VgqOJasQ9KLbzO5oiK0zWuIgk/JROV887FNqqwO1B5IPK2YCl9v0e";

export function createContainer(
  databaseUrl: string,
  config: ReturnType<typeof readAuthConfig>,
  clock: Clock = { now: () => new Date() },
) {
  const database = createDatabaseClient(databaseUrl);
  const users = new PrismaUserRepository(database);
  const tokens = new JwtTokenService(config.secret);
  const auth = new AuthService(users, new BcryptPasswordHasher(), tokens, dummyPasswordHash);
  const authController = new AuthController(
    auth,
    config.security.secureCookies,
    JWT_LIFETIME_SECONDS * 1_000,
  );
  const authenticateRequest = authenticate(tokens, auth, SESSION_COOKIE);

  const unitOfWork = new PrismaUnitOfWork(database);
  const services = new PrismaServiceRepository(database);
  const slots = new PrismaSlotRepository(database);
  const serviceController = new ServiceController(new ServiceService(services, unitOfWork));
  const slotController = new SlotController(new SlotService(services, slots, unitOfWork, clock));

  const bookings = new PrismaBookingRepository(database);
  const bookingController = new BookingController(new BookingService(bookings, unitOfWork, clock));
  const dashboardController = new DashboardController(
    new DashboardService(new PrismaDashboardQuery(database)),
  );

  return {
    database,
    unitOfWork,
    authenticate: authenticateRequest,
    api: {
      security: config.security,
      authRouter: createAuthRouter(authController, authenticateRequest, config.security),
      bookingRouter: createBookingRouter(
        bookingController,
        dashboardController,
        authenticateRequest,
        config.security,
      ),
      schedulingRouter: createSchedulingRouter(
        serviceController,
        slotController,
        authenticateRequest,
        config.security,
      ),
    },
  };
}
