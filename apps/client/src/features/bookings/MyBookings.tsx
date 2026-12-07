import { bookingStatusSchema, type BookingDTO, type BookingStatus } from "@bookly/shared";
import { CalendarDays } from "lucide-react";
import { useState } from "react";
import { apiError } from "../../shared/api";
import { formatDate, formatPrice } from "../../shared/format";
import { useNotify } from "../../shared/notifications";
import {
  Button,
  ButtonLink,
  Card,
  ConfirmDialog,
  Empty,
  ErrorState,
  Field,
  Loading,
  PageHeader,
  Pagination,
  StatusBadge,
  StatusOptions,
} from "../../shared/ui";
import { appointmentLabel, BookingDetails, customerCanCancel } from "./BookingDetails";
import { useCancelBookingMutation, useMyBookingsQuery } from "./bookingsApi";

export function MyBookingsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<BookingStatus>();
  const [details, setDetails] = useState<string>();
  const [target, setTarget] = useState<BookingDTO>();
  const [failure, setFailure] = useState("");
  const query = useMyBookingsQuery(
    { page, limit: 10, status },
    { refetchOnMountOrArgChange: true },
  );
  const [cancel, { isLoading }] = useCancelBookingMutation();
  const notify = useNotify();
  const data = query.currentData;

  async function confirm() {
    if (!target || isLoading) return;
    setFailure("");
    try {
      await cancel(target.id).unwrap();
      setTarget(undefined);
      notify("Booking cancelled.");
    } catch (error) {
      const result = apiError(error);
      setFailure(result.message);
      notify(result.message, "error");
      if (result.status === 409 || result.status === 404) void query.refetch();
    }
  }

  return (
    <div className="container page">
      <PageHeader
        title="My Bookings"
        description="View your appointment history and manage upcoming bookings."
        action={
          <ButtonLink to="/services" variant="secondary">
            Browse services
          </ButtonLink>
        }
      />
      <div className="filters">
        <Field label="Booking status">
          {(props) => (
            <select
              {...props}
              value={status ?? ""}
              onChange={(event) => {
                setStatus(bookingStatusSchema.safeParse(event.target.value).data);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              <StatusOptions />
            </select>
          )}
        </Field>
      </div>
      {query.isError ? (
        <ErrorState error={query.error} retry={query.refetch} />
      ) : !data ? (
        <Loading label="Loading your bookings" />
      ) : (
        <>
          {data.items.length ? (
            <div className="booking-list">
              {data.items.map((booking) => (
                <Card className="booking-row" key={booking.id}>
                  <span className="icon-tile">
                    <CalendarDays size={22} aria-hidden />
                  </span>
                  <div className="booking-row-main">
                    <h2>{booking.service.name}</h2>
                    <p>{appointmentLabel(booking)}</p>
                    <small className="muted">Requested {formatDate(booking.createdAt)}</small>
                  </div>
                  <div className="booking-row-price">
                    <StatusBadge status={booking.status} />
                    <strong>{formatPrice(booking.priceAtBooking)}</strong>
                  </div>
                  <div className="actions">
                    <Button variant="secondary" onClick={() => setDetails(booking.id)}>
                      Details
                    </Button>
                    {customerCanCancel(booking) && (
                      <Button
                        variant="quiet"
                        onClick={() => {
                          setFailure("");
                          setTarget(booking);
                        }}
                      >
                        Cancel booking
                      </Button>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <Empty title={status ? "No bookings with this status" : "You have no bookings yet"}>
              {status ? "Choose another status to see more bookings." : <LinkToServices />}
            </Empty>
          )}
          {(page > 1 || data.hasNextPage) && (
            <Pagination data={data} change={setPage} busy={query.isFetching} />
          )}
        </>
      )}
      {details && <BookingDetails id={details} close={() => setDetails(undefined)} />}
      {target && (
        <ConfirmDialog
          title="Cancel appointment?"
          confirmLabel="Cancel booking"
          danger
          busy={isLoading}
          error={failure}
          close={() => setTarget(undefined)}
          action={() => void confirm()}
        >
          Your appointment for {target.service.name} on {appointmentLabel(target)} will be
          cancelled.
        </ConfirmDialog>
      )}
    </div>
  );
}

function LinkToServices() {
  return (
    <ButtonLink to="/services" variant="secondary">
      Find an appointment
    </ButtonLink>
  );
}
