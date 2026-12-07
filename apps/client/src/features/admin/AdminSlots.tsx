import {
  createTimeSlotSchema,
  idParamsSchema,
  updateTimeSlotSchema,
  type AdminTimeSlotDTO,
  type DateRangeQueryDTO,
  type ServiceDTO,
} from "@bookly/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { DateFilter } from "../../shared/DateFilter";
import { apiError } from "../../shared/api";
import {
  businessFields,
  businessInstant,
  formatDate,
  formatInstant,
  formatTime,
} from "../../shared/format";
import { applyFieldErrors } from "../../shared/forms";
import { useNotify } from "../../shared/notifications";
import {
  Badge,
  Button,
  ConfirmDialog,
  Dialog,
  Empty,
  ErrorState,
  Field,
  InlineError,
  Loading,
  PageHeader,
  Pagination,
  Table,
} from "../../shared/ui";
import { useAdminServicesQuery } from "../services/servicesApi";
import {
  useAdminSlotsQuery,
  useCreateSlotMutation,
  useDeactivateSlotMutation,
  useUpdateSlotMutation,
} from "../slots/slotsApi";

const slotFormSchema = z
  .object({
    serviceId: idParamsSchema.shape.id,
    date: z.iso.date({ error: "Choose an appointment date." }),
    time: z.string().regex(/^\d{2}:\d{2}$/, "Choose a start time."),
  })
  .superRefine(({ date, time }, context) => {
    const startTime = businessInstant(date, time);
    if (!createTimeSlotSchema.safeParse({ startTime }).success || !startTime) {
      context.addIssue({
        code: "custom",
        path: ["time"],
        message: "Choose a valid local date and time.",
      });
    } else if (Date.parse(startTime) <= Date.now()) {
      context.addIssue({
        code: "custom",
        path: ["time"],
        message: "The start time must be in the future.",
      });
    }
  });

type SlotFormValues = z.infer<typeof slotFormSchema>;

function SlotForm({
  slot,
  services,
  close,
}: {
  slot?: AdminTimeSlotDTO;
  services: ServiceDTO[];
  close: () => void;
}) {
  const [create] = useCreateSlotMutation();
  const [update] = useUpdateSlotMutation();
  const [failure, setFailure] = useState("");
  const notify = useNotify();
  const active = services.filter((service) => service.isActive);
  const initial = slot ? businessFields(slot.startTime) : businessFields();
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { isSubmitting, errors },
  } = useForm<SlotFormValues>({
    resolver: zodResolver(slotFormSchema),
    defaultValues: {
      serviceId: slot?.serviceId ?? "",
      date: initial.date,
      time: slot ? initial.time : "",
    },
  });
  const [serviceId, date, time] = useWatch({ control, name: ["serviceId", "date", "time"] });
  const service = services.find((item) => item.id === serviceId);
  const start = businessInstant(date, time);
  const submit = handleSubmit(async (values) => {
    setFailure("");
    const startTime = businessInstant(values.date, values.time);
    try {
      if (slot)
        await update({ id: slot.id, body: updateTimeSlotSchema.parse({ startTime }) }).unwrap();
      else
        await create({
          serviceId: values.serviceId,
          body: createTimeSlotSchema.parse({ startTime }),
        }).unwrap();
      notify(slot ? "Time slot updated." : "Time slot created.");
      close();
    } catch (error) {
      const result = applyFieldErrors(error, ["serviceId", "date", "time"], setError);
      const startError = result.fields.find(
        ({ field }) => field === "startTime" || field === "body.startTime",
      );
      if (startError) setError("time", { message: startError.message });
      setFailure(result.message);
      notify(result.message, "error");
    }
  });

  return (
    <Dialog title={slot ? "Edit time slot" : "Create time slot"} close={close} busy={isSubmitting}>
      <form className="stack" onSubmit={submit} noValidate>
        {slot ? (
          <p>
            <strong>{slot.serviceName}</strong>
          </p>
        ) : (
          <Field label="Service" error={errors.serviceId?.message}>
            {(props) => (
              <select {...props} {...register("serviceId")}>
                <option value="">Choose an active service</option>
                {active.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}
        {!slot && !active.length && (
          <p className="muted">Create or reactivate a service before adding a slot.</p>
        )}
        <div className="field-grid">
          <Field label="Date (Yerevan)" error={errors.date?.message}>
            {(props) => (
              <input {...props} {...register("date")} type="date" min={businessFields().date} />
            )}
          </Field>
          <Field label="Start time (Yerevan)" error={errors.time?.message}>
            {(props) => <input {...props} {...register("time")} type="time" />}
          </Field>
        </div>
        {start && service && (
          <p className="muted">
            Estimated end ·{" "}
            {formatInstant(
              new Date(Date.parse(start) + service.durationMinutes * 60_000).toISOString(),
            )}
          </p>
        )}
        <InlineError>{failure}</InlineError>
        <div className="actions justify-end">
          <Button variant="secondary" disabled={isSubmitting} onClick={close}>
            Go back
          </Button>
          <Button type="submit" disabled={!slot && !active.length} busy={isSubmitting}>
            {slot ? "Save changes" : "Create slot"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function boolFilter(value: string) {
  return value === "" ? undefined : value === "true";
}

export function AdminSlotsPage() {
  const [page, setPage] = useState(1);
  const [serviceId, setServiceId] = useState("");
  const [activity, setActivity] = useState("");
  const [availability, setAvailability] = useState("");
  const [range, setRange] = useState<DateRangeQueryDTO>();
  const [form, setForm] = useState<"create" | AdminTimeSlotDTO>();
  const [target, setTarget] = useState<AdminTimeSlotDTO>();
  const [failure, setFailure] = useState("");
  const services = useAdminServicesQuery();
  const query = useAdminSlotsQuery({
    page,
    pageSize: 10,
    serviceId: serviceId || undefined,
    isActive: boolFilter(activity),
    isAvailable: boolFilter(availability),
    ...range,
  });
  const [deactivate, deactivation] = useDeactivateSlotMutation();
  const [update, updateState] = useUpdateSlotMutation();
  const busy = deactivation.isLoading || updateState.isLoading;
  const notify = useNotify();
  const data = query.currentData;

  async function changeActivity() {
    if (!target || busy) return;
    setFailure("");
    try {
      if (target.isActive)
        await deactivate({ id: target.id, serviceId: target.serviceId }).unwrap();
      else
        await update({
          id: target.id,
          body: updateTimeSlotSchema.parse({ isActive: true }),
        }).unwrap();
      notify(target.isActive ? "Time slot deactivated." : "Time slot reactivated.");
      setTarget(undefined);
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
        title="Time slots"
        description="Set appointment availability. Dates and times are in Yerevan."
        action={
          <Button disabled={!services.data || services.isError} onClick={() => setForm("create")}>
            <Plus size={18} aria-hidden /> Create slot
          </Button>
        }
      />
      <div className="filters">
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
        <Field label="Activity">
          {(props) => (
            <select
              {...props}
              value={activity}
              onChange={(event) => {
                setActivity(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All activity</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
          )}
        </Field>
        <Field label="Availability">
          {(props) => (
            <select
              {...props}
              value={availability}
              onChange={(event) => {
                setAvailability(event.target.value);
                setPage(1);
              }}
            >
              <option value="">All availability</option>
              <option value="true">Available</option>
              <option value="false">Unavailable</option>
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
        <Loading label="Loading time slots" />
      ) : (
        <>
          {data.items.length ? (
            <Table
              label="Time slots"
              headings={[
                "Service",
                "Appointment",
                "Activity",
                "Availability",
                "Booking history",
                "Actions",
              ]}
            >
              {data.items.map((slot) => {
                const future = Date.parse(slot.startTime) > Date.now();
                const serviceActive = services.data?.some(
                  (item) => item.id === slot.serviceId && item.isActive,
                );
                return (
                  <tr key={slot.id}>
                    <td>
                      <strong>{slot.serviceName}</strong>
                    </td>
                    <td>
                      {formatDate(slot.startTime)}
                      <small>
                        {formatTime(slot.startTime)}–{formatTime(slot.endTime)}
                        {formatDate(slot.startTime) !== formatDate(slot.endTime) &&
                          ` · ${formatDate(slot.endTime)}`}
                      </small>
                    </td>
                    <td>
                      <Badge tone={slot.isActive ? "green" : "neutral"}>
                        {slot.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td>
                      <Badge tone={slot.isAvailable && future ? "blue" : "neutral"}>
                        {slot.isAvailable && future ? "Available" : "Unavailable"}
                      </Badge>
                    </td>
                    <td>
                      {slot.hasActiveBooking
                        ? "Active booking"
                        : slot.hasBookingHistory
                          ? "Previous bookings"
                          : "—"}
                    </td>
                    <td>
                      <div className="table-actions">
                        <Button
                          variant="secondary"
                          disabled={
                            slot.hasBookingHistory || slot.hasActiveBooking || !services.data
                          }
                          onClick={() => setForm(slot)}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="quiet"
                          disabled={
                            slot.isActive ? slot.hasActiveBooking : !serviceActive || !future
                          }
                          onClick={() => {
                            setFailure("");
                            setTarget(slot);
                          }}
                        >
                          {slot.isActive ? "Deactivate" : "Reactivate"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </Table>
          ) : (
            <Empty title="No time slots found">Create a time slot or adjust your filters.</Empty>
          )}
          {(page > 1 || data.hasNextPage) && (
            <Pagination data={data} change={setPage} busy={query.isFetching} />
          )}
        </>
      )}
      {form && services.data && (
        <SlotForm
          slot={form === "create" ? undefined : form}
          services={services.data}
          close={() => setForm(undefined)}
        />
      )}
      {target && (
        <ConfirmDialog
          title={target.isActive ? "Deactivate time slot?" : "Reactivate time slot?"}
          confirmLabel={target.isActive ? "Deactivate slot" : "Reactivate slot"}
          danger={target.isActive}
          busy={busy}
          error={failure}
          close={() => setTarget(undefined)}
          action={() => void changeActivity()}
        >
          {target.serviceName} · {formatInstant(target.startTime)}
        </ConfirmDialog>
      )}
    </>
  );
}
