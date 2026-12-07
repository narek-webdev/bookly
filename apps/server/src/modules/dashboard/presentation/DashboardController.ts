import type { ApiSuccess, DashboardDTO } from "@bookly/shared";
import type { RequestHandler } from "express";
import type { DashboardService } from "../application/DashboardService.js";

export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  get: RequestHandler = async (_request, response) => {
    const data = await this.dashboard.getStatistics();
    response.json({ success: true, data } satisfies ApiSuccess<DashboardDTO>);
  };
}
