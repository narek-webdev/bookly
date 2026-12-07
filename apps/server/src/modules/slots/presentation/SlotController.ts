import {
  adminSlotQuerySchema,
  createTimeSlotSchema,
  dateRangeQuerySchema,
  idParamsSchema,
  updateTimeSlotSchema,
  type AdminTimeSlotDTO,
  type ApiSuccess,
  type AvailableSlotDTO,
  type PaginatedDTO,
  type TimeSlotDTO,
} from "@bookly/shared";
import type { RequestHandler } from "express";
import { parseInput } from "../../../middlewares/validate.js";
import type { SlotService } from "../application/SlotService.js";

export class SlotController {
  constructor(private readonly slots: SlotService) {}

  listAvailable: RequestHandler = async (request, response) => {
    const { id } = parseInput(idParamsSchema, request.params, "params");
    const range = parseInput(dateRangeQuerySchema, request.query, "query");
    const data = await this.slots.listAvailable(id, range);
    response
      .set("Cache-Control", "no-store")
      .json({ success: true, data } satisfies ApiSuccess<AvailableSlotDTO[]>);
  };

  listAdmin: RequestHandler = async (request, response) => {
    const query = parseInput(adminSlotQuerySchema, request.query, "query");
    const data = await this.slots.listAdmin(query);
    response
      .set("Cache-Control", "no-store")
      .json({ success: true, data } satisfies ApiSuccess<PaginatedDTO<AdminTimeSlotDTO>>);
  };

  create: RequestHandler = async (request, response) => {
    const { id } = parseInput(idParamsSchema, request.params, "params");
    const data = await this.slots.create(
      id,
      parseInput(createTimeSlotSchema, request.body, "body"),
    );
    response.status(201).json({ success: true, data } satisfies ApiSuccess<TimeSlotDTO>);
  };

  update: RequestHandler = async (request, response) => {
    const { id } = parseInput(idParamsSchema, request.params, "params");
    const data = await this.slots.update(
      id,
      parseInput(updateTimeSlotSchema, request.body, "body"),
    );
    response.json({ success: true, data } satisfies ApiSuccess<TimeSlotDTO>);
  };

  deactivate: RequestHandler = async (request, response) => {
    const { id } = parseInput(idParamsSchema, request.params, "params");
    await this.slots.deactivate(id);
    response.status(204).end();
  };
}
