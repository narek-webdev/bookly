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
import { api, empty, unwrap } from "../../shared/api";

const tags = (serviceId: string) => [
  { type: "Slot" as const, id: serviceId },
  { type: "Slot" as const, id: "ADMIN" },
];

const slotsApi = api.injectEndpoints({
  endpoints: (build) => ({
    availability: build.query<AvailableSlotDTO[], DateRangeQueryDTO & { serviceId: string }>({
      query: ({ serviceId, ...params }) => ({ url: `/services/${serviceId}/slots`, params }),
      transformResponse: unwrap<AvailableSlotDTO[]>,
      providesTags: (_result, _error, { serviceId }) => [{ type: "Slot", id: serviceId }],
    }),
    adminSlots: build.query<PaginatedDTO<AdminTimeSlotDTO>, AdminSlotQueryDTO>({
      query: (params) => ({ url: "/admin/slots", params }),
      transformResponse: unwrap<PaginatedDTO<AdminTimeSlotDTO>>,
      providesTags: [{ type: "Slot", id: "ADMIN" }],
    }),
    createSlot: build.mutation<TimeSlotDTO, { serviceId: string; body: CreateTimeSlotDTO }>({
      query: ({ serviceId, body }) => ({
        url: `/services/${serviceId}/slots`,
        method: "POST",
        body,
      }),
      transformResponse: unwrap<TimeSlotDTO>,
      invalidatesTags: (result) => (result ? tags(result.serviceId) : []),
    }),
    updateSlot: build.mutation<TimeSlotDTO, { id: string; body: UpdateTimeSlotDTO }>({
      query: ({ id, body }) => ({ url: `/slots/${id}`, method: "PATCH", body }),
      transformResponse: unwrap<TimeSlotDTO>,
      invalidatesTags: (result) => (result ? tags(result.serviceId) : []),
    }),
    deactivateSlot: build.mutation<void, { id: string; serviceId: string }>({
      query: ({ id }) => ({ url: `/slots/${id}`, method: "DELETE" }),
      transformResponse: empty,
      invalidatesTags: (_result, error, { serviceId }) => (error ? [] : tags(serviceId)),
    }),
  }),
});

export const {
  useAvailabilityQuery,
  useAdminSlotsQuery,
  useCreateSlotMutation,
  useUpdateSlotMutation,
  useDeactivateSlotMutation,
} = slotsApi;
