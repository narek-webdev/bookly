import type { LoginDTO, RegisterDTO, UserDTO } from "@bookly/shared";
import { api, apiError, empty, unwrap } from "../../shared/api";

export const authApi = api.injectEndpoints({
  endpoints: (build) => ({
    me: build.query<UserDTO, void>({
      query: () => "/auth/me",
      transformResponse: unwrap<UserDTO>,
      providesTags: ["User"],
    }),
    register: build.mutation<UserDTO, RegisterDTO>({
      query: (body) => ({ url: "/auth/register", method: "POST", body }),
      transformResponse: unwrap<UserDTO>,
    }),
    login: build.mutation<UserDTO, LoginDTO>({
      query: (body) => ({ url: "/auth/login", method: "POST", body }),
      transformResponse: unwrap<UserDTO>,
    }),
    logout: build.mutation<void, void>({
      query: () => ({ url: "/auth/logout", method: "POST" }),
      transformResponse: empty,
    }),
  }),
});

export const { useRegisterMutation, useLoginMutation, useLogoutMutation } = authApi;

export function useAuth() {
  const query = authApi.useMeQuery(undefined, {
    refetchOnFocus: true,
    pollingInterval: 60_000,
    skipPollingIfUnfocused: true,
  });
  if (query.isError) {
    return apiError(query.error).status === 401
      ? { state: "guest" as const }
      : { state: "error" as const, error: query.error, retry: query.refetch };
  }
  if (!query.data) return { state: "loading" as const };
  return { state: "authenticated" as const, user: query.data };
}
