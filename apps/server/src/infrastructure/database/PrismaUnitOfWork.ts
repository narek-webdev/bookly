import { SchedulingConflictError } from "../../core/errors/AppError.js";
import type { ITransactionContext, IUnitOfWork } from "../../core/interfaces/IUnitOfWork.js";
import { Prisma, type PrismaClient } from "../../generated/prisma/client.js";
import {
  PrismaBookingRepository,
  PrismaServiceRepository,
  PrismaSlotRepository,
} from "./repositories.js";

export class PrismaUnitOfWork implements IUnitOfWork {
  constructor(private readonly database: PrismaClient) {}

  execute<T>(operation: (context: ITransactionContext) => Promise<T>): Promise<T> {
    return this.database
      .$transaction(
        (transaction) =>
          operation({
            services: new PrismaServiceRepository(transaction),
            slots: new PrismaSlotRepository(transaction),
            bookings: new PrismaBookingRepository(transaction),
          }),
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          maxWait: 10_000,
          timeout: 20_000,
        },
      )
      .catch((error: unknown) => {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
          throw new SchedulingConflictError(
            "CONCURRENT_MODIFICATION",
            "A concurrent change prevented the operation. Try again.",
            { cause: error },
          );
        }
        throw error;
      });
  }
}
