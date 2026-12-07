import type { BookingDTO, UpdateBookingStatusDTO } from "@bookly/shared";
import { formatDate, formatInstant, formatPrice, formatTime } from "../../shared/format";
import { Dialog, ErrorState, Loading, StatusBadge } from "../../shared/ui";
import { useBookingQuery } from "./bookingsApi";

export function appointmentLabel(booking: BookingDTO) {
  const { startTime, endTime } = booking.slot;
  const startDate = formatDate(startTime);
  const end = formatDate(endTime) === startDate ? formatTime(endTime) : formatInstant(endTime);
  return `${startDate} · ${formatTime(startTime)}–${end}`;
}

export function customerCanCancel(booking: BookingDTO, now = Date.now()) {
  return (
    (booking.status === "PENDING" || booking.status === "CONFIRMED") &&
    now < Date.parse(booking.slot.startTime)
  );
}

export function adminTransitions(
  booking: BookingDTO,
  now = Date.now(),
): UpdateBookingStatusDTO["status"][] {
  if (booking.status === "PENDING")
    return now < Date.parse(booking.slot.startTime) ? ["CONFIRMED", "CANCELLED"] : ["CANCELLED"];
  if (booking.status === "CONFIRMED")
    return now >= Date.parse(booking.slot.endTime) ? ["COMPLETED", "CANCELLED"] : ["CANCELLED"];
  return [];
}

export function BookingDetails({ id, close }: { id: string; close: () => void }) {
  const query = useBookingQuery(id, { refetchOnMountOrArgChange: true });
  const booking = query.currentData;
  return (
    <Dialog title="Booking details" close={close}>
      {query.isError ? (
        <ErrorState error={query.error} retry={query.refetch} />
      ) : !booking ? (
        <Loading label="Loading booking details" />
      ) : (
        <dl className="stack">
          <div className="summary-line">
            <dt>Service</dt>
            <dd>{booking.service.name}</dd>
          </div>
          {"customer" in booking && (
            <div className="summary-line">
              <dt>Customer</dt>
              <dd>
                {booking.customer.firstName} {booking.customer.lastName}{" "}
                <small>{booking.customer.email}</small>
              </dd>
            </div>
          )}
          <div className="summary-line">
            <dt>Appointment</dt>
            <dd>{appointmentLabel(booking)}</dd>
          </div>
          <div className="summary-line">
            <dt>Status</dt>
            <dd>
              <StatusBadge status={booking.status} />
            </dd>
          </div>
          <div className="summary-line">
            <dt>Price at booking</dt>
            <dd>{formatPrice(booking.priceAtBooking)}</dd>
          </div>
          <div className="summary-line">
            <dt>Requested</dt>
            <dd>{formatInstant(booking.createdAt)}</dd>
          </div>
          {booking.cancelledAt && (
            <div className="summary-line">
              <dt>Cancelled</dt>
              <dd>{formatInstant(booking.cancelledAt)}</dd>
            </div>
          )}
        </dl>
      )}
    </Dialog>
  );
}
