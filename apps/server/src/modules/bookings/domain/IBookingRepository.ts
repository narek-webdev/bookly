import type { AdminBookingDTO, AdminBookingQueryDTO, BookingStatus } from "@bookly/shared";
import type { SlotInterval } from "../../slots/domain/ISlotRepository.js";

export interface BookingSnapshot {
  id: string;
  userId: string;
  slotId: string;
  status: BookingStatus;
  priceAtBooking: string;
}

export interface BookingRecord extends BookingSnapshot {
  cancelledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  slot: SlotInterval & { service: AdminBookingDTO["service"] };
  customer: AdminBookingDTO["customer"];
}

export interface IBookingRepository {
  hasHistoryForSlot(slotId: string): Promise<boolean>;
  findActiveBySlot(slotId: string): Promise<BookingSnapshot | null>;
  findById(id: string, userId?: string): Promise<BookingRecord | null>;
  findReference(id: string, userId?: string): Promise<{ slotId: string; serviceId: string } | null>;
  list(query: AdminBookingQueryDTO, userId?: string): Promise<BookingRecord[]>;
  createPending(
    booking: Pick<BookingSnapshot, "userId" | "slotId" | "priceAtBooking">,
  ): Promise<BookingRecord>;
  /** Acquire after locking the service and slot. Valid only inside the Unit of Work. */
  lockById(id: string): Promise<BookingRecord | null>;
  /** Persist the domain transition while holding the booking lock. */
  saveStatus(
    id: string,
    state: Pick<BookingRecord, "status" | "cancelledAt">,
  ): Promise<BookingRecord>;
}
