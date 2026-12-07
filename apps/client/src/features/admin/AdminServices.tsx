import {
  createServiceSchema,
  updateServiceSchema,
  type CreateServiceDTO,
  type ServiceDTO,
} from "@bookly/shared";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useSearchParams } from "react-router-dom";
import { apiError } from "../../shared/api";
import { formatPrice } from "../../shared/format";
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
  Table,
} from "../../shared/ui";
import {
  useAdminServicesQuery,
  useCreateServiceMutation,
  useDeactivateServiceMutation,
  useUpdateServiceMutation,
} from "../services/servicesApi";

function ServiceForm({ service, close }: { service?: ServiceDTO; close: () => void }) {
  const notify = useNotify();
  const [create] = useCreateServiceMutation();
  const [update] = useUpdateServiceMutation();
  const [failure, setFailure] = useState("");
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CreateServiceDTO>({
    resolver: zodResolver(createServiceSchema),
    defaultValues: service
      ? {
          name: service.name,
          description: service.description,
          durationMinutes: service.durationMinutes,
          price: service.price,
        }
      : undefined,
  });
  const submit = handleSubmit(async (body) => {
    setFailure("");
    try {
      if (service) await update({ id: service.id, body: updateServiceSchema.parse(body) }).unwrap();
      else await create(body).unwrap();
      notify(service ? "Service updated." : "Service created.");
      close();
    } catch (error) {
      const result = applyFieldErrors(
        error,
        ["name", "description", "durationMinutes", "price"],
        setError,
      );
      setFailure(result.message);
      notify(result.message, "error");
    }
  });
  return (
    <Dialog title={service ? "Edit service" : "Create service"} close={close} busy={isSubmitting}>
      <form className="stack" onSubmit={submit} noValidate>
        <Field label="Service name" error={errors.name?.message}>
          {(props) => <input {...props} {...register("name")} maxLength={150} />}
        </Field>
        <Field label="Description" error={errors.description?.message}>
          {(props) => (
            <textarea {...props} {...register("description")} rows={4} maxLength={2000} />
          )}
        </Field>
        <div className="field-grid">
          <Field label="Duration (minutes)" error={errors.durationMinutes?.message}>
            {(props) => (
              <input
                {...props}
                {...register("durationMinutes", { valueAsNumber: true })}
                type="number"
                min={1}
                max={1440}
                step={1}
              />
            )}
          </Field>
          <Field label="Price (AMD)" error={errors.price?.message}>
            {(props) => <input {...props} {...register("price")} inputMode="decimal" />}
          </Field>
        </div>
        <InlineError>{failure}</InlineError>
        <div className="actions justify-end">
          <Button variant="secondary" disabled={isSubmitting} onClick={close}>
            Go back
          </Button>
          <Button type="submit" busy={isSubmitting}>
            {service ? "Save changes" : "Create service"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function AdminServicesPage() {
  const query = useAdminServicesQuery();
  const [params, setParams] = useSearchParams();
  const [editing, setEditing] = useState<ServiceDTO>();
  const [target, setTarget] = useState<ServiceDTO>();
  const [failure, setFailure] = useState("");
  const [deactivate, deactivation] = useDeactivateServiceMutation();
  const [update, updateState] = useUpdateServiceMutation();
  const busy = deactivation.isLoading || updateState.isLoading;
  const notify = useNotify();

  async function changeActivity() {
    if (!target || busy) return;
    setFailure("");
    try {
      if (target.isActive) await deactivate(target.id).unwrap();
      else
        await update({
          id: target.id,
          body: updateServiceSchema.parse({ isActive: true }),
        }).unwrap();
      notify(target.isActive ? "Service deactivated." : "Service reactivated.");
      setTarget(undefined);
    } catch (error) {
      const { message } = apiError(error);
      setFailure(message);
      notify(message, "error");
    }
  }

  function closeForm() {
    setEditing(undefined);
    if (params.has("create")) setParams({}, { replace: true });
  }

  return (
    <>
      <PageHeader
        title="Services"
        description="Manage the services customers can book."
        action={
          <Button onClick={() => setParams({ create: "1" })}>
            <Plus size={18} aria-hidden /> Create service
          </Button>
        }
      />
      {query.isError ? (
        <ErrorState error={query.error} retry={query.refetch} />
      ) : !query.data ? (
        <Loading label="Loading services" />
      ) : query.data.length ? (
        <Table label="Services" headings={["Service", "Duration", "Price", "Activity", "Actions"]}>
          {query.data.map((service) => (
            <tr key={service.id}>
              <td>
                <strong>{service.name}</strong>
                <small className="table-description">{service.description}</small>
              </td>
              <td>{service.durationMinutes} min</td>
              <td className="whitespace-nowrap">{formatPrice(service.price)}</td>
              <td>
                <Badge tone={service.isActive ? "green" : "neutral"}>
                  {service.isActive ? "Active" : "Inactive"}
                </Badge>
              </td>
              <td>
                <div className="table-actions">
                  <Button variant="secondary" onClick={() => setEditing(service)}>
                    Edit
                  </Button>
                  <Button
                    variant="quiet"
                    onClick={() => {
                      setFailure("");
                      setTarget(service);
                    }}
                  >
                    {service.isActive ? "Deactivate" : "Reactivate"}
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <Empty title="No services yet">Create a service to start offering appointments.</Empty>
      )}
      {(params.get("create") === "1" || editing) && (
        <ServiceForm service={editing} close={closeForm} />
      )}
      {target && (
        <ConfirmDialog
          title={target.isActive ? "Deactivate service?" : "Reactivate service?"}
          confirmLabel={target.isActive ? "Deactivate service" : "Reactivate service"}
          danger={target.isActive}
          busy={busy}
          error={failure}
          close={() => setTarget(undefined)}
          action={() => void changeActivity()}
        >
          {target.isActive
            ? `Deactivating ${target.name} prevents new bookings and preserves historical bookings.`
            : `Customers will be able to book available appointments for ${target.name} again.`}
        </ConfirmDialog>
      )}
    </>
  );
}
