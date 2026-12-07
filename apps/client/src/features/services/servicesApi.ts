import type { CreateServiceDTO, ServiceDTO, UpdateServiceDTO } from "@bookly/shared";
import { api, empty, unwrap } from "../../shared/api";

const servicesApi = api.injectEndpoints({
  endpoints: (build) => ({
    services: build.query<ServiceDTO[], void>({
      query: () => "/services",
      transformResponse: unwrap<ServiceDTO[]>,
      providesTags: [{ type: "Service", id: "LIST" }],
    }),
    service: build.query<ServiceDTO, string>({
      query: (id) => `/services/${id}`,
      transformResponse: unwrap<ServiceDTO>,
      providesTags: (_result, _error, id) => [{ type: "Service", id }],
    }),
    adminServices: build.query<ServiceDTO[], void>({
      query: () => "/admin/services",
      transformResponse: unwrap<ServiceDTO[]>,
      providesTags: [{ type: "Service", id: "LIST" }],
    }),
    createService: build.mutation<ServiceDTO, CreateServiceDTO>({
      query: (body) => ({ url: "/services", method: "POST", body }),
      transformResponse: unwrap<ServiceDTO>,
      invalidatesTags: (result) => (result ? [{ type: "Service", id: "LIST" }, "Dashboard"] : []),
    }),
    updateService: build.mutation<ServiceDTO, { id: string; body: UpdateServiceDTO }>({
      query: ({ id, body }) => ({ url: `/services/${id}`, method: "PATCH", body }),
      transformResponse: unwrap<ServiceDTO>,
      invalidatesTags: (result, _error, { id, body }) =>
        result
          ? [
              { type: "Service", id },
              { type: "Service", id: "LIST" },
              { type: "Slot", id },
              { type: "Slot", id: "ADMIN" },
              ...(body.isActive === undefined ? [] : ["Dashboard" as const]),
            ]
          : [],
    }),
    deactivateService: build.mutation<void, string>({
      query: (id) => ({ url: `/services/${id}`, method: "DELETE" }),
      transformResponse: empty,
      invalidatesTags: (_result, error, id) =>
        error
          ? []
          : [
              { type: "Service", id },
              { type: "Service", id: "LIST" },
              { type: "Slot", id },
              { type: "Slot", id: "ADMIN" },
              "Dashboard",
            ],
    }),
  }),
});

export const {
  useServicesQuery,
  useServiceQuery,
  useAdminServicesQuery,
  useCreateServiceMutation,
  useUpdateServiceMutation,
  useDeactivateServiceMutation,
} = servicesApi;
