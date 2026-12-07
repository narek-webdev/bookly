import { createBookingSchema, idParamsSchema, type BookingDTO } from "@bookly/shared";
import { skipToken } from "@reduxjs/toolkit/query";
import { ArrowLeft, ArrowRight, CalendarCheck, CalendarDays, Clock3 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../app/store";
import { apiError } from "../../shared/api";
import {
  businessFields,
  dateBounds,
  formatDate,
  formatPrice,
  formatTime,
} from "../../shared/format";
import { useNotify } from "../../shared/notifications";
import {
  Button,
  ButtonLink,
  Card,
  Empty,
  ErrorState,
  Field,
  InlineError,
  Loading,
  PageHeader,
  StatusBadge,
} from "../../shared/ui";
import { useServiceQuery } from "../services/servicesApi";
import { useAvailabilityQuery } from "../slots/slotsApi";
import { resetBookingDraft, selectDate, selectService, selectSlot } from "./bookingDraft";
import { useCreateBookingMutation } from "./bookingsApi";

export function BookingPage() {
  const { serviceId } = useParams();
  const parsed = idParamsSchema.safeParse({ id: serviceId });
  return parsed.success ? (
    <Appointment key={parsed.data.id} serviceId={parsed.data.id} />
  ) : (
    <div className="container page">
      <Empty title="Service unavailable">
        <Link className="text-link" to="/services">
          Browse services
        </Link>
      </Empty>
    </div>
  );
}

function Appointment({ serviceId }: { serviceId: string }) {
  const dispatch = useAppDispatch();
  const draft = useAppSelector((state) => state.bookingDraft);
  const service = useServiceQuery(serviceId);
  const [created, setCreated] = useState<BookingDTO>();
  const [failure, setFailure] = useState("");
  const pending = useRef(false);
  const [create, creation] = useCreateBookingMutation();
  const notify = useNotify();
  const today = businessFields().date;
  const date =
    draft.serviceId === serviceId && draft.date && draft.date >= today ? draft.date : today;
  const { from, to } = dateBounds(date, date);
  const slots = useAvailabilityQuery(
    !created && service.currentData && from && to ? { serviceId, from, to } : skipToken,
    { refetchOnMountOrArgChange: true },
  );
  const available =
    slots.currentData?.filter((slot) => Date.parse(slot.startTime) > Date.now()) ?? [];
  const selected =
    draft.serviceId === serviceId && draft.date === date
      ? available.find((slot) => slot.id === draft.slotId)
      : undefined;

  useEffect(() => {
    if (created) return;
    if (draft.serviceId !== serviceId) dispatch(selectService(serviceId));
    if (draft.serviceId !== serviceId || draft.date !== date) dispatch(selectDate(date));
  }, [date, created, dispatch, draft.date, draft.serviceId, serviceId]);

  async function submit() {
    if (!selected || slots.isFetching || slots.isError || pending.current) return;
    if (Date.parse(selected.startTime) <= Date.now()) {
      dispatch(selectSlot(null));
      setFailure("That appointment has already started. Please choose another time.");
      void slots.refetch();
      return;
    }
    const payload = createBookingSchema.parse({ slotId: selected.id });
    pending.current = true;
    setFailure("");
    try {
      const booking = await create(payload).unwrap();
      setCreated(booking);
      dispatch(resetBookingDraft());
      notify("Appointment request sent.");
    } catch (error) {
      const result = apiError(error);
      const message =
        result.code === "SLOT_ALREADY_BOOKED"
          ? "Someone just booked that time. Please choose another appointment."
          : result.message;
      setFailure(message);
      notify(message, "error");
      if (result.status === 409 || result.status === 404) {
        dispatch(selectSlot(null));
        void slots.refetch();
        if (result.code === "SERVICE_INACTIVE") void service.refetch();
      }
    } finally {
      pending.current = false;
    }
  }

  if (created)
    return (
      <div className="container page">
        <Card className="confirmation stack">
          <span className="icon-tile">
            <CalendarCheck size={25} aria-hidden />
          </span>
          <PageHeader
            title="Appointment request sent"
            description="Your booking is pending administrator confirmation."
          />
          <div className="summary-line">
            <strong>{created.service.name}</strong>
            <StatusBadge status={created.status} />
          </div>
          <div className="summary-line">
            <span>
              {formatDate(created.slot.startTime)} · {formatTime(created.slot.startTime)}–
              {formatTime(created.slot.endTime)}
            </span>
            <strong>{formatPrice(created.priceAtBooking)}</strong>
          </div>
          <ButtonLink to="/account/bookings">
            Go to My Bookings <ArrowRight size={18} aria-hidden />
          </ButtonLink>
        </Card>
      </div>
    );

  return (
    <div className="container page">
      <Link className="text-link back-link" to={`/services/${serviceId}`}>
        <ArrowLeft size={17} aria-hidden /> Back to service
      </Link>
      <PageHeader
        title="Book an appointment"
        description="Choose a date and an available time in Yerevan."
      />
      {service.isError ? (
        <ErrorState error={service.error} retry={service.refetch} />
      ) : !service.currentData ? (
        <Loading label="Loading booking service" />
      ) : (
        <div className="split-layout">
          <Card className="booking-picker stack">
            <h2>
              <CalendarDays size={22} aria-hidden /> Date and time
            </h2>
            <Field label="Appointment date" hint="All times are in Asia/Yerevan.">
              {(props) => (
                <input
                  {...props}
                  type="date"
                  min={today}
                  max="9999-12-30"
                  value={date}
                  disabled={creation.isLoading}
                  onChange={(event) => {
                    if (event.target.value && event.target.validity.valid) {
                      dispatch(selectDate(event.target.value));
                      setFailure("");
                    }
                  }}
                />
              )}
            </Field>
            <fieldset disabled={creation.isLoading}>
              <legend>Available times</legend>
              {slots.isError ? (
                <ErrorState error={slots.error} retry={slots.refetch} />
              ) : !slots.currentData || slots.isFetching ? (
                <Loading label="Loading available times" />
              ) : available.length ? (
                <div className="time-grid">
                  {available.map((slot) => (
                    <label className="time-option" key={slot.id}>
                      <input
                        type="radio"
                        name="available-time"
                        checked={selected?.id === slot.id}
                        onChange={() => {
                          dispatch(selectSlot(slot.id));
                          setFailure("");
                        }}
                      />
                      <span>{formatTime(slot.startTime)}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <Empty title="No times available">
                  Choose another date to see more appointments.
                </Empty>
              )}
            </fieldset>
          </Card>
          <Card className="summary stack">
            <h2>Booking summary</h2>
            <strong className="text-lg">{service.currentData.name}</strong>
            <div className="summary-line">
              <span>
                <Clock3 size={17} aria-hidden /> Duration
              </span>
              <strong>{service.currentData.durationMinutes} min</strong>
            </div>
            <div className="summary-line">
              <span>Appointment</span>
              <strong>
                {selected
                  ? `${formatDate(selected.startTime)} · ${formatTime(selected.startTime)}`
                  : "Choose a time"}
              </strong>
            </div>
            <div className="summary-line">
              <span>Current price</span>
              <strong>{formatPrice(service.currentData.price)}</strong>
            </div>
            <InlineError>{failure}</InlineError>
            <Button
              busy={creation.isLoading}
              disabled={!selected || slots.isFetching || slots.isError}
              onClick={() => void submit()}
            >
              Confirm booking <ArrowRight size={18} aria-hidden />
            </Button>
          </Card>
        </div>
      )}
    </div>
  );
}
