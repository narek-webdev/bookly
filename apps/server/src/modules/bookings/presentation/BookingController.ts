import {
  adminBookingQuerySchema,
  bookingQuerySchema,
  createBookingSchema,
  idParamsSchema,
  updateBookingStatusSchema,
  type ApiSuccess,
} from "@bookly/shared";
import type { Request, RequestHandler } from "express";
import { UnauthorizedError } from "../../../core/errors/AppError.js";
import { parseInput } from "../../../middlewares/validate.js";
import type { BookingService } from "../application/BookingService.js";

function actor(request: Request) {
  if (!request.authUser) throw new UnauthorizedError();
  return request.authUser;
}

export class BookingController {
  constructor(private readonly bookings: BookingService) {}

  create: RequestHandler = async (request, response) => {
    const data = await this.bookings.create(
      actor(request),
      parseInput(createBookingSchema, request.body, "body"),
    );
    response.status(201).json({ success: true, data } satisfies ApiSuccess<typeof data>);
  };

  listMine: RequestHandler = async (request, response) => {
    const data = await this.bookings.listMine(
      actor(request),
      parseInput(bookingQuerySchema, request.query, "query"),
    );
    response.json({ success: true, data } satisfies ApiSuccess<typeof data>);
  };

  listAdmin: RequestHandler = async (request, response) => {
    const data = await this.bookings.listAdmin(
      actor(request),
      parseInput(adminBookingQuerySchema, request.query, "query"),
    );
    response.json({ success: true, data } satisfies ApiSuccess<typeof data>);
  };

  get: RequestHandler = async (request, response) => {
    const { id } = parseInput(idParamsSchema, request.params, "params");
    const data = await this.bookings.get(actor(request), id);
    response.json({ success: true, data } satisfies ApiSuccess<typeof data>);
  };

  cancel: RequestHandler = async (request, response) => {
    const { id } = parseInput(idParamsSchema, request.params, "params");
    const data = await this.bookings.cancel(actor(request), id);
    response.json({ success: true, data } satisfies ApiSuccess<typeof data>);
  };

  updateStatus: RequestHandler = async (request, response) => {
    const { id } = parseInput(idParamsSchema, request.params, "params");
    const data = await this.bookings.updateStatus(
      actor(request),
      id,
      parseInput(updateBookingStatusSchema, request.body, "body"),
    );
    response.json({ success: true, data } satisfies ApiSuccess<typeof data>);
  };
}
