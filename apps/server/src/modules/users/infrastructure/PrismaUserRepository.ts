import { normalizeEmail } from "@bookly/shared";
import { z } from "zod";
import { ConflictError } from "../../../core/errors/AppError.js";
import { Prisma } from "../../../generated/prisma/client.js";
import type { IUserRepository } from "../domain/IUserRepository.js";
import type { CreateUserData, User, UserCredentials } from "../domain/User.js";

const userSelection = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  role: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

const duplicateEmailMeta = z.object({
  driverAdapterError: z.object({
    cause: z.object({ constraint: z.object({ index: z.literal("users_email_key") }) }),
  }),
});

export class PrismaUserRepository implements IUserRepository {
  constructor(private readonly database: Pick<Prisma.TransactionClient, "user">) {}

  findById(id: string): Promise<User | null> {
    return this.database.user.findUnique({ where: { id }, select: userSelection });
  }

  findByEmail(email: string): Promise<UserCredentials | null> {
    return this.database.user.findUnique({
      where: { email: normalizeEmail(email) },
      select: { ...userSelection, passwordHash: true },
    });
  }

  async create({ firstName, lastName, email, role, passwordHash }: CreateUserData): Promise<User> {
    try {
      return await this.database.user.create({
        data: { firstName, lastName, email: normalizeEmail(email), role, passwordHash },
        select: userSelection,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002" &&
        duplicateEmailMeta.safeParse(error.meta).success
      ) {
        throw new ConflictError();
      }
      throw error;
    }
  }
}
