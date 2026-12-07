import type { AdminSlotQueryDTO } from "@bookly/shared";

export interface SlotInterval {
  startTime: Date;
  endTime: Date;
}

export interface SlotSnapshot extends SlotInterval {
  id: string;
  serviceId: string;
  isActive: boolean;
}

export interface SlotRecord extends SlotSnapshot {
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminSlotRecord extends SlotRecord {
  serviceName: string;
  serviceIsActive: boolean;
  hasActiveBooking: boolean;
  hasBookingHistory: boolean;
}

export interface ISlotRepository {
  findById(id: string): Promise<SlotRecord | null>;
  lockById(id: string): Promise<SlotRecord | null>;
  create(slot: Omit<SlotSnapshot, "id">): Promise<SlotRecord>;
  update(id: string, input: Partial<SlotInterval & { isActive: boolean }>): Promise<SlotRecord>;
  listAvailable(
    serviceId: string,
    from: Date,
    to: Date,
    now: Date,
  ): Promise<(SlotInterval & { id: string })[]>;
  listAdmin(query: AdminSlotQueryDTO, now: Date): Promise<AdminSlotRecord[]>;
}
