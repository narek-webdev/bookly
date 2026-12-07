import type { ApiFailure } from "@bookly/shared";
import type { ErrorRequestHandler } from "express";
import { AppError } from "../core/errors/AppError.js";

function toAppError(error: unknown) {
  if (error instanceof AppError) return error;
  if (error instanceof URIError && "status" in error && error.status === 400) {
    return new AppError(400, "VALIDATION_ERROR", "Invalid request URL.");
  }

  if (error instanceof Error && "type" in error) {
    switch (error.type) {
      case "entity.parse.failed":
        return new AppError(400, "VALIDATION_ERROR", "Malformed JSON body.");
      case "entity.too.large":
        return new AppError(413, "VALIDATION_ERROR", "Request body is too large.");
      case "encoding.unsupported":
      case "charset.unsupported":
        return new AppError(415, "VALIDATION_ERROR", "Unsupported request body encoding.");
      case "request.aborted":
      case "request.size.invalid":
        return new AppError(400, "VALIDATION_ERROR", "Invalid request body.");
    }
  }

  console.error("Bookly encountered an unexpected request error.");
  return new AppError(500, "INTERNAL_SERVER_ERROR", "An unexpected error occurred.");
}

export const handleError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) {
    next(new Error("Bookly encountered a response error."));
    return;
  }

  const { status, code, message, details } = toAppError(error);
  response.status(status).json({
    success: false,
    error: { code, message, ...(details && { details }) },
  } satisfies ApiFailure);
};
