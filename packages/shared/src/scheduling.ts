import { z } from "zod";
import {
  instantSchema,
  positiveQueryInt,
  rangeFields,
  rangeIssue,
  validRange,
} from "./queryValidation.js";

export interface ServiceDTO {
  id: string;
  name: string;
  description: string;
  durationMinutes: number;
  price: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AvailableSlotDTO {
  id: string;
  startTime: string;
  endTime: string;
}

export interface TimeSlotDTO extends AvailableSlotDTO {
  serviceId: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminTimeSlotDTO extends TimeSlotDTO {
  serviceName: string;
  isAvailable: boolean;
  hasActiveBooking: boolean;
  hasBookingHistory: boolean;
}

export interface PaginatedDTO<T> {
  items: T[];
  page: number;
  pageSize: number;
  hasNextPage: boolean;
}

export const idParamsSchema = z.strictObject({ id: z.uuid() });

export const createServiceSchema = z.strictObject({
  name: z.string().trim().min(1).max(150),
  description: z.string().trim().min(1).max(2_000),
  durationMinutes: z.number().int().min(1).max(1_440),
  price: z.string().regex(/^\d{1,8}(?:\.\d{1,2})?$(?![\s\S])/, {
    message: "Expected a non-negative decimal with up to eight integer and two fractional digits.",
  }),
});

const hasFields = (input: object) => Object.keys(input).length > 0;
const emptyPatch = { message: "Provide at least one field to update." };

export const updateServiceSchema = createServiceSchema
  .extend({ isActive: z.boolean() })
  .partial()
  .refine(hasFields, emptyPatch);

export const createTimeSlotSchema = z.strictObject({ startTime: instantSchema });
export const updateTimeSlotSchema = createTimeSlotSchema
  .extend({ isActive: z.boolean() })
  .partial()
  .refine(hasFields, emptyPatch);

export const dateRangeQuerySchema = z.strictObject(rangeFields).refine(validRange, rangeIssue);

const boolQuery = z.enum(["true", "false"]).transform((value) => value === "true");
export const paginationQuerySchema = z.strictObject({
  page: positiveQueryInt(10_000).default(1),
  pageSize: positiveQueryInt(100).default(25),
});

export const adminSlotQuerySchema = paginationQuerySchema
  .extend({
    from: rangeFields.from.optional(),
    to: rangeFields.to.optional(),
    serviceId: z.uuid().optional(),
    isActive: boolQuery.optional(),
    isAvailable: boolQuery.optional(),
  })
  .refine(validRange, rangeIssue);

export type CreateServiceDTO = z.infer<typeof createServiceSchema>;
export type UpdateServiceDTO = z.infer<typeof updateServiceSchema>;
export type CreateTimeSlotDTO = z.infer<typeof createTimeSlotSchema>;
export type UpdateTimeSlotDTO = z.infer<typeof updateTimeSlotSchema>;
export type DateRangeQueryDTO = z.infer<typeof dateRangeQuerySchema>;
export type PaginationQueryDTO = z.infer<typeof paginationQuerySchema>;
export type AdminSlotQueryDTO = z.infer<typeof adminSlotQuerySchema>;
