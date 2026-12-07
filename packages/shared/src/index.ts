import { z } from "zod";

export const API_PREFIX = "/api/v1";
export const HEALTH_PATH = `${API_PREFIX}/health`;

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiFailure {
  success: false;
  error: {
    code: string;
    message: string;
    details?: { field: string; message: string }[];
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export const healthResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({ status: z.literal("ok") }),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;

export const UserRole = { CUSTOMER: "CUSTOMER", ADMIN: "ADMIN" } as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];
export const userRoleSchema = z.enum(UserRole);

export interface UserDTO {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

const nameSchema = z.string().trim().min(1).max(100);
const emailSchema = z.string().transform(normalizeEmail).pipe(z.string().max(255).pipe(z.email()));
const passwordSchema = (minimumLength: number) =>
  z
    .string()
    .refine((password) => Array.from(password).length >= minimumLength, {
      message: `Password must be at least ${minimumLength} characters.`,
    })
    .refine((password) => new TextEncoder().encode(password).length <= 72, {
      message: "Password must be at most 72 UTF-8 bytes.",
    });

export const registerSchema = z.strictObject({
  firstName: nameSchema,
  lastName: nameSchema,
  email: emailSchema,
  password: passwordSchema(8),
});

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: passwordSchema(1),
});

export type RegisterDTO = z.infer<typeof registerSchema>;
export type LoginDTO = z.infer<typeof loginSchema>;
export type AuthResponse = ApiResponse<UserDTO>;

export * from "./scheduling.js";
export * from "./bookings.js";
