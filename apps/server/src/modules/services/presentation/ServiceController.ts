import {
  idParamsSchema,
  updateServiceSchema,
  type ApiSuccess,
  type CreateServiceDTO,
  type ServiceDTO,
} from "@bookly/shared";
import type { RequestHandler, Response } from "express";
import { parseInput } from "../../../middlewares/validate.js";
import type { ServiceService } from "../application/ServiceService.js";

export class ServiceController {
  constructor(private readonly services: ServiceService) {}

  listPublic: RequestHandler = async (_request, response) => {
    const data = await this.services.listPublic();
    response.json({ success: true, data } satisfies ApiSuccess<ServiceDTO[]>);
  };

  getPublic: RequestHandler = async (request, response) => {
    const { id } = parseInput(idParamsSchema, request.params, "params");
    const data = await this.services.getPublicById(id);
    response.json({ success: true, data } satisfies ApiSuccess<ServiceDTO>);
  };

  listAdmin: RequestHandler = async (_request, response) => {
    const data = await this.services.listAdmin();
    response
      .set("Cache-Control", "no-store")
      .json({ success: true, data } satisfies ApiSuccess<ServiceDTO[]>);
  };

  create = async (input: CreateServiceDTO, response: Response) => {
    const data = await this.services.create(input);
    response.status(201).json({ success: true, data } satisfies ApiSuccess<ServiceDTO>);
  };

  update: RequestHandler = async (request, response) => {
    const { id } = parseInput(idParamsSchema, request.params, "params");
    const data = await this.services.update(
      id,
      parseInput(updateServiceSchema, request.body, "body"),
    );
    response.json({ success: true, data } satisfies ApiSuccess<ServiceDTO>);
  };

  deactivate: RequestHandler = async (request, response) => {
    const { id } = parseInput(idParamsSchema, request.params, "params");
    await this.services.deactivate(id);
    response.status(204).end();
  };
}
