import { BookingStatus, UserRole } from "@bookly/shared";

export class InvalidBookingTransitionError extends Error {}
export class BookingTimeRestrictionError extends Error {}

export class Booking {
  readonly #startTime: number;
  readonly #endTime: number;
  #status: BookingStatus;
  #cancelledAt: number | null;

  constructor(
    readonly id: string,
    readonly userId: string,
    readonly priceAtBooking: string,
    state: {
      status: BookingStatus;
      cancelledAt: Date | null;
      startTime: Date;
      endTime: Date;
    },
  ) {
    // Legacy cancelled rows may lack a timestamp. Their terminal status still applies.
    if (state.status !== BookingStatus.CANCELLED && state.cancelledAt !== null) {
      throw new Error("Inconsistent persisted booking cancellation state.");
    }
    this.#status = state.status;
    this.#cancelledAt = state.cancelledAt?.getTime() ?? null;
    this.#startTime = state.startTime.getTime();
    this.#endTime = state.endTime.getTime();
  }

  getStatus(): BookingStatus {
    return this.#status;
  }

  getCancelledAt(): Date | null {
    return this.#cancelledAt === null ? null : new Date(this.#cancelledAt);
  }

  confirm(now: Date): void {
    this.requireStatus(BookingStatus.PENDING);
    if (now.getTime() >= this.#startTime) {
      throw new BookingTimeRestrictionError(
        "Confirmation is allowed only before the appointment starts.",
      );
    }
    this.#status = BookingStatus.CONFIRMED;
  }

  cancel(now: Date, actorRole: UserRole): void {
    this.requireStatus(BookingStatus.PENDING, BookingStatus.CONFIRMED);
    if (actorRole === UserRole.CUSTOMER && now.getTime() >= this.#startTime) {
      throw new BookingTimeRestrictionError(
        "Customer cancellation is allowed only before the appointment starts.",
      );
    }
    this.#status = BookingStatus.CANCELLED;
    this.#cancelledAt = now.getTime();
  }

  complete(now: Date): void {
    this.requireStatus(BookingStatus.CONFIRMED);
    if (now.getTime() < this.#endTime) {
      throw new BookingTimeRestrictionError(
        "Completion is allowed at or after the appointment ends.",
      );
    }
    this.#status = BookingStatus.COMPLETED;
  }

  private requireStatus(...allowed: BookingStatus[]): void {
    if (!allowed.includes(this.#status)) {
      throw new InvalidBookingTransitionError("The booking cannot make this status transition.");
    }
  }
}
