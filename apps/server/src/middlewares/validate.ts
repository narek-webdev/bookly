import type { RequestHandler, Response } from "express";
import type { ZodType } from "zod";
import { AppError, ValidationError } from "../core/errors/AppError.js";

export const requireJson: RequestHandler = (request, _response, next) => {
  if (request.get("Content-Type")?.split(";", 1)[0]?.trim().toLowerCase() !== "application/json") {
    throw new AppError(415, "VALIDATION_ERROR", "Content-Type must be application/json.");
  }
  next();
};

export function parseInput<T>(
  schema: ZodType<T>,
  input: unknown,
  source: "body" | "params" | "query",
): T {
  const parsed = schema.safeParse(input);
  if (parsed.success) return parsed.data;
  const issues = parsed.error.issues;
  const details = issues.map((issue) => ({
    field: issue.path.join(".") || source,
    message: issue.code === "unrecognized_keys" ? "Unexpected field(s)." : issue.message,
  }));
  if (
    issues.every((issue) => issue.code === "custom" && issue.params?.code === "INVALID_DATE_RANGE")
  ) {
    throw new AppError(400, "INVALID_DATE_RANGE", "Invalid date range.", details);
  }
  throw new ValidationError(details);
}

export function validate<T>(
  schema: ZodType<T>,
  handler: (input: T, response: Response) => Promise<void>,
): RequestHandler {
  return async (request, response) => {
    await handler(parseInput(schema, request.body, "body"), response);
  };
}
