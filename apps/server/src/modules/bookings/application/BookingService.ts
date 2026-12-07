import {
  BookingStatus,
  UserRole,
  type AdminBookingDTO,
  type AdminBookingQueryDTO,
  type BookingDTO,
  type BookingQueryDTO,
  type CreateBookingDTO,
  type PaginatedDTO,
  type UpdateBookingStatusDTO,
  type UserDTO,
} from "@bookly/shared";
import {
  BookingConflictError,
  ForbiddenError,
  NotFoundError,
} from "../../../core/errors/AppError.js";
import type { Clock } from "../../../core/interfaces/Clock.js";
import type { ITransactionContext, IUnitOfWork } from "../../../core/interfaces/IUnitOfWork.js";
import { requireActiveService, requireFutureStart } from "../../slots/domain/TimeSlot.js";
import {
  Booking,
  BookingTimeRestrictionError,
  InvalidBookingTransitionError,
} from "../domain/Booking.js";
import type { BookingRecord, IBookingRepository } from "../domain/IBookingRepository.js";

type Actor = Pick<UserDTO, "id" | "role">;

function toDTO(booking: BookingRecord): BookingDTO {
  return {
    id: booking.id,
    status: booking.status,
    priceAtBooking: booking.priceAtBooking,
    service: booking.slot.service,
    slot: {
      id: booking.slotId,
      startTime: booking.slot.startTime.toISOString(),
      endTime: booking.slot.endTime.toISOString(),
    },
    cancelledAt: booking.cancelledAt?.toISOString() ?? null,
    createdAt: booking.createdAt.toISOString(),
    updatedAt: booking.updatedAt.toISOString(),
  };
}

function toAdminDTO(booking: BookingRecord): AdminBookingDTO {
  return { ...toDTO(booking), customer: booking.customer };
}

function pageOf<T>(
  records: BookingRecord[],
  { page, limit }: BookingQueryDTO,
  toItem: (record: BookingRecord) => T,
): PaginatedDTO<T> {
  return {
    items: records.slice(0, limit).map(toItem),
    page,
    pageSize: limit,
    hasNextPage: records.length > limit,
  };
}

function requireRole(actor: Actor, role: UserRole) {
  if (actor.role !== role) throw new ForbiddenError();
}

function ownerFilter(actor: Actor) {
  return actor.role === UserRole.ADMIN ? undefined : actor.id;
}

async function lockAppointment(
  { services, slots }: ITransactionContext,
  serviceId: string,
  slotId: string,
) {
  const service = await services.lockById(serviceId);
  if (!service) throw new NotFoundError();
  const slot = await slots.lockById(slotId);
  if (!slot || slot.serviceId !== service.id) throw new NotFoundError();
  return { service, slot };
}

export class BookingService {
  constructor(
    private readonly bookings: Pick<IBookingRepository, "list" | "findById">,
    private readonly unitOfWork: IUnitOfWork,
    private readonly clock: Clock,
  ) {}

  async create(actor: Actor, { slotId }: CreateBookingDTO): Promise<BookingDTO> {
    requireRole(actor, UserRole.CUSTOMER);
    return this.unitOfWork.execute(async (transaction) => {
      const reference = await transaction.slots.findById(slotId);
      if (!reference) throw new NotFoundError();
      const { service, slot } = await lockAppointment(transaction, reference.serviceId, slotId);
      requireActiveService(service.isActive);
      if (!slot.isActive) throw new BookingConflictError("SLOT_INACTIVE", "The slot is inactive.");
      requireFutureStart(slot.startTime, this.clock.now());
      if (await transaction.bookings.findActiveBySlot(slot.id)) {
        throw new BookingConflictError(
          "SLOT_ALREADY_BOOKED",
          "The slot already has an active booking.",
        );
      }
      return toDTO(
        await transaction.bookings.createPending({
          userId: actor.id,
          slotId: slot.id,
          priceAtBooking: service.price,
        }),
      );
    });
  }

  async listMine(actor: Actor, query: BookingQueryDTO) {
    requireRole(actor, UserRole.CUSTOMER);
    return pageOf(await this.bookings.list(query, actor.id), query, toDTO);
  }

  async listAdmin(actor: Actor, query: AdminBookingQueryDTO) {
    requireRole(actor, UserRole.ADMIN);
    return pageOf(await this.bookings.list(query), query, toAdminDTO);
  }

  async get(actor: Actor, id: string) {
    const booking = await this.bookings.findById(id, ownerFilter(actor));
    if (!booking) throw new NotFoundError();
    return actor.role === UserRole.ADMIN ? toAdminDTO(booking) : toDTO(booking);
  }

  async cancel(actor: Actor, id: string) {
    const booking = await this.transition(actor, id, BookingStatus.CANCELLED);
    return actor.role === UserRole.ADMIN ? toAdminDTO(booking) : toDTO(booking);
  }

  async updateStatus(actor: Actor, id: string, { status }: UpdateBookingStatusDTO) {
    requireRole(actor, UserRole.ADMIN);
    return toAdminDTO(await this.transition(actor, id, status));
  }

  private async transition(actor: Actor, id: string, status: UpdateBookingStatusDTO["status"]) {
    try {
      return await this.unitOfWork.execute(async (transaction) => {
        const owner = ownerFilter(actor);
        const reference = await transaction.bookings.findReference(id, owner);
        if (!reference) throw new NotFoundError();
        const { slot } = await lockAppointment(transaction, reference.serviceId, reference.slotId);
        const record = await transaction.bookings.lockById(id);
        if (
          !record ||
          record.slotId !== slot.id ||
          (owner !== undefined && record.userId !== owner)
        ) {
          throw new NotFoundError();
        }
        const booking = new Booking(record.id, record.userId, record.priceAtBooking, {
          status: record.status,
          cancelledAt: record.cancelledAt,
          startTime: slot.startTime,
          endTime: slot.endTime,
        });
        const now = this.clock.now();
        switch (status) {
          case BookingStatus.CONFIRMED:
            booking.confirm(now);
            break;
          case BookingStatus.CANCELLED:
            booking.cancel(now, actor.role);
            break;
          case BookingStatus.COMPLETED:
            booking.complete(now);
            break;
        }
        return transaction.bookings.saveStatus(booking.id, {
          status: booking.getStatus(),
          cancelledAt: booking.getCancelledAt(),
        });
      });
    } catch (error) {
      if (error instanceof InvalidBookingTransitionError) {
        throw new BookingConflictError("INVALID_BOOKING_TRANSITION", error.message);
      }
      if (error instanceof BookingTimeRestrictionError) {
        throw new BookingConflictError("BOOKING_TIME_RESTRICTION", error.message);
      }
      throw error;
    }
  }
}
