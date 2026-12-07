import type {
  AdminSlotQueryDTO,
  AdminTimeSlotDTO,
  AvailableSlotDTO,
  CreateTimeSlotDTO,
  DateRangeQueryDTO,
  PaginatedDTO,
  TimeSlotDTO,
  UpdateTimeSlotDTO,
} from "@bookly/shared";
import { NotFoundError, SchedulingConflictError } from "../../../core/errors/AppError.js";
import type { Clock } from "../../../core/interfaces/Clock.js";
import type { IUnitOfWork } from "../../../core/interfaces/IUnitOfWork.js";
import type { IServiceRepository } from "../../services/domain/IServiceRepository.js";
import type { ISlotRepository, SlotInterval, SlotRecord } from "../domain/ISlotRepository.js";
import { requireActiveService, requireFutureStart, scheduleInterval } from "../domain/TimeSlot.js";

function toAvailableDTO(slot: SlotInterval & { id: string }): AvailableSlotDTO {
  return {
    id: slot.id,
    startTime: slot.startTime.toISOString(),
    endTime: slot.endTime.toISOString(),
  };
}

function toDTO(slot: SlotRecord): TimeSlotDTO {
  return {
    ...toAvailableDTO(slot),
    serviceId: slot.serviceId,
    isActive: slot.isActive,
    createdAt: slot.createdAt.toISOString(),
    updatedAt: slot.updatedAt.toISOString(),
  };
}

export class SlotService {
  constructor(
    private readonly services: Pick<IServiceRepository, "findActiveById">,
    private readonly slots: Pick<ISlotRepository, "listAvailable" | "listAdmin">,
    private readonly unitOfWork: IUnitOfWork,
    private readonly clock: Clock,
  ) {}

  async listAvailable(serviceId: string, range: DateRangeQueryDTO) {
    if (!(await this.services.findActiveById(serviceId))) throw new NotFoundError();
    const slots = await this.slots.listAvailable(
      serviceId,
      new Date(range.from),
      new Date(range.to),
      this.clock.now(),
    );
    return slots.map(toAvailableDTO);
  }

  async listAdmin(query: AdminSlotQueryDTO): Promise<PaginatedDTO<AdminTimeSlotDTO>> {
    const now = this.clock.now();
    const slots = await this.slots.listAdmin(query, now);
    return {
      page: query.page,
      pageSize: query.pageSize,
      hasNextPage: slots.length > query.pageSize,
      items: slots.slice(0, query.pageSize).map((slot) => ({
        ...toDTO(slot),
        serviceName: slot.serviceName,
        hasActiveBooking: slot.hasActiveBooking,
        hasBookingHistory: slot.hasBookingHistory,
        isAvailable:
          slot.isActive && slot.serviceIsActive && slot.startTime > now && !slot.hasActiveBooking,
      })),
    };
  }

  async create(serviceId: string, input: CreateTimeSlotDTO) {
    return this.unitOfWork.execute(async ({ services, slots }) => {
      const service = await services.lockById(serviceId);
      if (!service) throw new NotFoundError();
      requireActiveService(service.isActive);
      const interval = scheduleInterval(
        new Date(input.startTime),
        service.durationMinutes,
        this.clock.now(),
      );
      return toDTO(await slots.create({ ...interval, serviceId, isActive: true }));
    });
  }

  async update(id: string, input: UpdateTimeSlotDTO) {
    return toDTO(await this.modify(id, input));
  }

  async deactivate(id: string) {
    await this.modify(id, { isActive: false });
  }

  private modify(id: string, input: UpdateTimeSlotDTO) {
    return this.unitOfWork.execute(async ({ services, slots, bookings }) => {
      // The owning service is immutable. Discover it without taking the slot lock.
      const reference = await slots.findById(id);
      if (!reference) throw new NotFoundError();
      const service = await services.lockById(reference.serviceId);
      if (!service) throw new NotFoundError();
      const slot = await slots.lockById(id);
      if (!slot) throw new NotFoundError();

      const startTime = input.startTime === undefined ? slot.startTime : new Date(input.startTime);
      const rescheduling = startTime.getTime() !== slot.startTime.getTime();
      const isActive = input.isActive ?? slot.isActive;
      const changingActivity = isActive !== slot.isActive;

      if (
        (rescheduling || (changingActivity && !isActive)) &&
        (await bookings.findActiveBySlot(id))
      ) {
        throw new SchedulingConflictError(
          "SLOT_HAS_BOOKINGS",
          "The slot has a pending or confirmed booking.",
        );
      }
      if (rescheduling && (await bookings.hasHistoryForSlot(id))) {
        throw new SchedulingConflictError(
          "SLOT_HAS_HISTORY",
          "The slot has booking history. Create a new slot to change the time.",
        );
      }

      const now = this.clock.now();
      if (changingActivity && isActive) {
        requireActiveService(service.isActive);
        requireFutureStart(startTime, now);
      }
      const interval = rescheduling
        ? scheduleInterval(startTime, service.durationMinutes, now)
        : {};
      if (!rescheduling && !changingActivity) return slot;
      return slots.update(id, { ...interval, ...(changingActivity && { isActive }) });
    });
  }
}
