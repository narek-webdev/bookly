import type { DashboardDTO } from "@bookly/shared";
import { api, unwrap } from "../../shared/api";

export const { useDashboardQuery } = api.injectEndpoints({
  endpoints: (build) => ({
    dashboard: build.query<DashboardDTO, void>({
      query: () => "/admin/dashboard",
      transformResponse: unwrap<DashboardDTO>,
      providesTags: ["Dashboard"],
    }),
  }),
});
