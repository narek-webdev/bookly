import type {
  AdminBookingDTO,
  AdminBookingQueryDTO,
  BookingDTO,
  BookingQueryDTO,
  CreateBookingDTO,
  PaginatedDTO,
  UpdateBookingStatusDTO,
} from "@bookly/shared";
import { api, unwrap } from "../../shared/api";

const bookingTags = (booking: BookingDTO | undefined) =>
  booking
    ? [
        { type: "Booking" as const, id: booking.id },
        { type: "Booking" as const, id: "LIST" },
        { type: "Slot" as const, id: booking.service.id },
        { type: "Slot" as const, id: "ADMIN" },
        "Dashboard" as const,
      ]
    : [];

const bookingsApi = api.injectEndpoints({
  endpoints: (build) => ({
    myBookings: build.query<PaginatedDTO<BookingDTO>, BookingQueryDTO>({
      query: (params) => ({ url: "/bookings/me", params }),
      transformResponse: unwrap<PaginatedDTO<BookingDTO>>,
      providesTags: [{ type: "Booking", id: "LIST" }],
    }),
    adminBookings: build.query<PaginatedDTO<AdminBookingDTO>, AdminBookingQueryDTO>({
      query: (params) => ({ url: "/admin/bookings", params }),
      transformResponse: unwrap<PaginatedDTO<AdminBookingDTO>>,
      providesTags: [{ type: "Booking", id: "LIST" }],
    }),
    booking: build.query<BookingDTO | AdminBookingDTO, string>({
      query: (id) => `/bookings/${id}`,
      transformResponse: unwrap<BookingDTO | AdminBookingDTO>,
      providesTags: (_result, _error, id) => [{ type: "Booking", id }],
    }),
    createBooking: build.mutation<BookingDTO, CreateBookingDTO>({
      query: (body) => ({ url: "/bookings", method: "POST", body }),
      transformResponse: unwrap<BookingDTO>,
      invalidatesTags: bookingTags,
    }),
    cancelBooking: build.mutation<BookingDTO | AdminBookingDTO, string>({
      query: (id) => ({ url: `/bookings/${id}/cancel`, method: "PATCH" }),
      transformResponse: unwrap<BookingDTO | AdminBookingDTO>,
      invalidatesTags: bookingTags,
    }),
    updateBookingStatus: build.mutation<
      AdminBookingDTO,
      { id: string; body: UpdateBookingStatusDTO }
    >({
      query: ({ id, body }) => ({ url: `/admin/bookings/${id}/status`, method: "PATCH", body }),
      transformResponse: unwrap<AdminBookingDTO>,
      invalidatesTags: bookingTags,
    }),
  }),
});

export const {
  useMyBookingsQuery,
  useAdminBookingsQuery,
  useBookingQuery,
  useCreateBookingMutation,
  useCancelBookingMutation,
  useUpdateBookingStatusMutation,
} = bookingsApi;
