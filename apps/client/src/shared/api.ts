import { API_PREFIX, type ApiSuccess } from "@bookly/shared";
import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { z } from "zod";

const request = fetchBaseQuery({
  baseUrl: API_PREFIX,
  credentials: "include",
  timeout: 15_000,
});

export const api = createApi({
  baseQuery: async (args, context, options) => {
    const result = await request(args, context, options);
    const url = typeof args === "string" ? args : args.url;
    if (result.error?.status === 401 && !url.startsWith("/auth/")) {
      context.dispatch(api.util.invalidateTags(["User"]));
    }
    return result;
  },
  tagTypes: ["User", "Service", "Slot", "Booking", "Dashboard"],
  endpoints: () => ({}),
  refetchOnReconnect: true,
});

export const unwrap = <T>(response: ApiSuccess<T>): T => response.data;
export const empty = (): void => undefined;

const failureSchema = z.object({
  success: z.literal(false),
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.array(z.object({ field: z.string(), message: z.string() })).optional(),
  }),
});

export function apiError(error: unknown) {
  const status = error && typeof error === "object" && "status" in error ? error.status : undefined;
  const data = error && typeof error === "object" && "data" in error ? error.data : undefined;
  const failure = failureSchema.safeParse(data).data?.error;
  const messages: Record<number, string> = {
    400: "Check the information you entered.",
    401: "Please sign in again to continue.",
    403: "You do not have access to this action.",
    404: "This item is no longer available.",
    409: "This item changed. Refresh and try again.",
    429: "Too many requests. Please wait a moment and try again.",
  };
  const fallback = typeof status === "number" ? messages[status] : undefined;
  return {
    status,
    code: failure?.code,
    fields: failure?.details ?? [],
    message: fallback
      ? status === 429
        ? fallback
        : (failure?.message ?? fallback)
      : status === "FETCH_ERROR" || status === "TIMEOUT_ERROR"
        ? "Could not reach Bookly. Check your connection and try again."
        : "Bookly could not complete this request. Please try again.",
  };
}
