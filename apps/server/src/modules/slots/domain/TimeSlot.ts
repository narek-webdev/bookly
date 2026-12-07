import { SchedulingConflictError } from "../../../core/errors/AppError.js";
import type { SlotInterval } from "./ISlotRepository.js";

export function requireActiveService(isActive: boolean) {
  if (!isActive) throw new SchedulingConflictError("SERVICE_INACTIVE", "The service is inactive.");
}

export function requireFutureStart(startTime: Date, now: Date) {
  if (startTime <= now) {
    throw new SchedulingConflictError("SLOT_IN_PAST", "The slot must start in the future.");
  }
}

export function scheduleInterval(
  startTime: Date,
  durationMinutes: number,
  now: Date,
): SlotInterval {
  requireFutureStart(startTime, now);
  return { startTime, endTime: new Date(startTime.getTime() + durationMinutes * 60_000) };
}
