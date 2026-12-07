import { z } from "zod";
import type { PrismaClient } from "../src/generated/prisma/client.js";
import { BcryptPasswordHasher } from "../src/infrastructure/security/BcryptPasswordHasher.js";

const administratorSchema = z.object({
  ADMIN_EMAIL: z.string().trim().toLowerCase().max(255).pipe(z.email()),
  ADMIN_PASSWORD: z
    .string()
    .min(8)
    .refine((password) => Buffer.byteLength(password) <= 72),
  ADMIN_FIRST_NAME: z.string().trim().min(1).max(100),
  ADMIN_LAST_NAME: z.string().trim().min(1).max(100),
});

export function readAdministrator(env: NodeJS.ProcessEnv) {
  const result = administratorSchema.safeParse(env);
  if (!result.success) {
    const fields = [...new Set(result.error.issues.map((issue) => issue.path[0]))];
    throw new SeedError(`Check these administrator settings: ${fields.join(", ")}.`);
  }
  return result.data;
}

export class SeedError extends Error {}

export async function seedAdministrator(
  database: PrismaClient,
  settings: ReturnType<typeof readAdministrator>,
) {
  const email = settings.ADMIN_EMAIL;
  const passwordHash = await new BcryptPasswordHasher().hash(settings.ADMIN_PASSWORD);

  return database.$transaction(async (transaction) => {
    const result = await transaction.user.createMany({
      data: {
        email,
        firstName: settings.ADMIN_FIRST_NAME,
        lastName: settings.ADMIN_LAST_NAME,
        passwordHash,
        role: "ADMIN",
      },
      skipDuplicates: true,
    });

    const account = await transaction.user.findUniqueOrThrow({
      where: { email },
      select: { role: true },
    });

    if (account.role !== "ADMIN") {
      throw new SeedError("The configured administrator email belongs to a customer account.");
    }
    return result.count === 1;
  });
}

export const demoServices = [
  {
    id: "e89f077a-bd54-4e54-b5de-83ffa3a12b66",
    name: "Professional Haircut",
    description: "Consultation, haircut, and finish.",
    durationMinutes: 45,
    price: "7000.00",
  },
  {
    id: "773c2a7b-b866-49cb-9977-891d968215a5",
    name: "Beard Styling",
    description: "Beard trim, shaping, and styling.",
    durationMinutes: 30,
    price: "4500.00",
  },
  {
    id: "ca7db323-6d62-4c47-bc34-023e4bb3618b",
    name: "Hair Consultation",
    description: "A consultation about hair care and styling options.",
    durationMinutes: 30,
    price: "3500.00",
  },
];

export async function seedDemo(database: PrismaClient, now: Date = new Date()) {
  return database.$transaction(
    async (transaction) => {
      await transaction.service.createMany({ data: demoServices, skipDuplicates: true });
      let created = 0;
      for (const demo of demoServices) {
        await transaction.$queryRaw`SELECT id FROM services WHERE id = ${demo.id}::uuid FOR UPDATE`;
        const service = await transaction.service.findUniqueOrThrow({ where: { id: demo.id } });
        if (!service.isActive) continue;

        for (let day = 1; day <= 3; day++) {
          for (const hour of [6, 9, 12]) {
            const startTime = new Date(now);
            startTime.setUTCDate(startTime.getUTCDate() + day);
            startTime.setUTCHours(hour, 0, 0, 0);
            const endTime = new Date(startTime.getTime() + service.durationMinutes * 60_000);
            const collision = await transaction.timeSlot.findFirst({
              where: {
                serviceId: service.id,
                OR: [
                  { startTime },
                  { isActive: true, startTime: { lt: endTime }, endTime: { gt: startTime } },
                ],
              },
              select: { id: true },
            });
            if (collision) continue;
            await transaction.timeSlot.create({
              data: { serviceId: service.id, startTime, endTime },
            });
            created++;
          }
        }
      }

      return created;
    },
    { timeout: 30_000 },
  );
}
