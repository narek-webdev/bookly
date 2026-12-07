import {
  bookingStatusSchema,
  type AdminBookingDTO,
  type DateRangeQueryDTO,
  type UpdateBookingStatusDTO,
} from "@bookly/shared";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { DateFilter } from "../../shared/DateFilter";
import { apiError } from "../../shared/api";
import { formatInstant, formatPrice } from "../../shared/format";
import { useNotify } from "../../shared/notifications";
import {
  Button,
  ConfirmDialog,
  Empty,
  ErrorState,
  Field,
  Loading,
  PageHeader,
  Pagination,
  StatusBadge,
  StatusOptions,
  Table,
} from "../../shared/ui";
import { adminTransitions, appointmentLabel, BookingDetails } from "../bookings/BookingDetails";
import { useAdminBookingsQuery, useUpdateBookingStatusMutation } from "../bookings/bookingsApi";
import { useAdminServicesQuery } from "../services/servicesApi";

const actions = { CONFIRMED: "Confirm", CANCELLED: "Cancel", COMPLETED: "Complete" };

export function AdminBookingsPage() {
  const [params, setParams] = useSearchParams();
  const status = bookingStatusSchema.safeParse(params.get("status")).data;
  const [page, setPage] = useState(1);
  const [serviceId, setServiceId] = useState("");
  const [range, setRange] = useState<DateRangeQueryDTO>();
  const [details, setDetails] = useState<string>();
  const [target, setTarget] = useState<{
    booking: AdminBookingDTO;
    status: UpdateBookingStatusDTO["status"];
  }>();
  const [failure, setFailure] = useState("");
  const query = useAdminBookingsQuery({
    page,
    limit: 10,
    status,
    serviceId: serviceId || undefined,
    ...range,
  });
  const services = useAdminServicesQuery();
  const [update, { isLoading }] = useUpdateBookingStatusMutation();
  const notify = useNotify();
  const data = query.currentData;

  async function confirm() {
    if (!target || isLoading) return;
    setFailure("");
    try {
      const result = await update({
        id: target.booking.id,
        body: { status: target.status },
      }).unwrap();
      setTarget(undefined);
      notify(`Booking ${result.status.toLowerCase()}.`);
    } catch (error) {
      const result = apiError(error);
      setFailure(result.message);
      notify(result.message, "error");
      if (result.status === 409 || result.status === 404) void query.refetch();
    }
  }

  return (
    <>
      <PageHeader
        title="Bookings"
        description="Review customer appointments and update booking status."
      />
      <div className="filters">
        <Field label="Booking status">
          {(props) => (
            <select
              {...props}
              value={status ?? ""}
              onChange={(event) => {
                setParams(event.target.value ? { status: event.target.value } : {});
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              <StatusOptions />
            </select>
          )}
        </Field>
        <Field label="Service">
          {(props) => (
            <select
              {...props}
              value={serviceId}
              onChange={(event) => {
                setServiceId(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All services</option>
              {services.data?.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <DateFilter
          apply={(next) => {
            setRange(next);
            setPage(1);
          }}
        />
        {services.isError && <ErrorState error={services.error} retry={services.refetch} />}
      </div>
      {query.isError ? (
        <ErrorState error={query.error} retry={query.refetch} />
      ) : !data ? (
        <Loading label="Loading bookings" />
      ) : (
        <>
          {data.items.length ? (
            <Table
              label="Bookings"
              headings={[
                "Customer",
                "Service",
                "Appointment (Yerevan)",
                "Price",
                "Status",
                "Requested",
                "Actions",
              ]}
            >
              {data.items.map((booking) => (
                <tr key={booking.id}>
                  <td>
                    <strong>
                      {booking.customer.firstName} {booking.customer.lastName}
                    </strong>
                    <small>{booking.customer.email}</small>
                  </td>
                  <td>{booking.service.name}</td>
                  <td>{appointmentLabel(booking)}</td>
                  <td className="whitespace-nowrap">{formatPrice(booking.priceAtBooking)}</td>
                  <td>
                    <StatusBadge status={booking.status} />
                  </td>
                  <td>{formatInstant(booking.createdAt)}</td>
                  <td>
                    <div className="table-actions">
                      <Button variant="secondary" onClick={() => setDetails(booking.id)}>
                        Details
                      </Button>
                      {adminTransitions(booking).map((next) => (
                        <Button
                          key={next}
                          variant="quiet"
                          onClick={() => {
                            setFailure("");
                            setTarget({ booking, status: next });
                          }}
                        >
                          {actions[next]}
                        </Button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <Empty title="No bookings found">
              Bookings matching your filters will appear here.
            </Empty>
          )}
          {(page > 1 || data.hasNextPage) && (
            <Pagination data={data} busy={query.isFetching} change={setPage} />
          )}
        </>
      )}
      {details && <BookingDetails id={details} close={() => setDetails(undefined)} />}
      {target && (
        <ConfirmDialog
          title={`${actions[target.status]} booking?`}
          confirmLabel={`${actions[target.status]} booking`}
          danger={target.status === "CANCELLED"}
          busy={isLoading}
          error={failure}
          action={() => void confirm()}
          close={() => setTarget(undefined)}
        >
          {target.booking.service.name} for {target.booking.customer.firstName}{" "}
          {target.booking.customer.lastName} · {appointmentLabel(target.booking)}
        </ConfirmDialog>
      )}
    </>
  );
}
