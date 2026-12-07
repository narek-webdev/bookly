import { z } from "zod";
import { positiveQueryInt, rangeFields, rangeIssue, validRange } from "./queryValidation.js";
import type { AvailableSlotDTO, ServiceDTO } from "./scheduling.js";

export const BookingStatus = {
  PENDING: "PENDING",
  CONFIRMED: "CONFIRMED",
  CANCELLED: "CANCELLED",
  COMPLETED: "COMPLETED",
} as const;
export type BookingStatus = (typeof BookingStatus)[keyof typeof BookingStatus];
export const bookingStatusSchema = z.enum(BookingStatus);

export interface BookingDTO {
  id: string;
  status: BookingStatus;
  priceAtBooking: string;
  service: Pick<ServiceDTO, "id" | "name">;
  slot: AvailableSlotDTO;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminBookingDTO extends BookingDTO {
  customer: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
}

export interface DashboardDTO {
  totalBookings: number;
  pendingBookings: number;
  confirmedBookings: number;
  cancelledBookings: number;
  completedBookings: number;
  activeServices: number;
}

export const createBookingSchema = z.strictObject({ slotId: z.uuid() });
export const updateBookingStatusSchema = z.strictObject({
  status: bookingStatusSchema.exclude([BookingStatus.PENDING]),
});

export const bookingQuerySchema = z.strictObject({
  page: positiveQueryInt(10_000).default(1),
  limit: positiveQueryInt(100).default(10),
  status: bookingStatusSchema.optional(),
});

export const adminBookingQuerySchema = bookingQuerySchema
  .extend({
    serviceId: z.uuid().optional(),
    from: rangeFields.from.optional(),
    to: rangeFields.to.optional(),
  })
  .refine(validRange, rangeIssue);

export type CreateBookingDTO = z.infer<typeof createBookingSchema>;
export type UpdateBookingStatusDTO = z.infer<typeof updateBookingStatusSchema>;
export type BookingQueryDTO = z.infer<typeof bookingQuerySchema>;
export type AdminBookingQueryDTO = z.infer<typeof adminBookingQuerySchema>;
