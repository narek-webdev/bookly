import type { ApiFailure } from "@bookly/shared";

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: NonNullable<ApiFailure["error"]["details"]>,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = new.target.name;
  }
}

export class ValidationError extends AppError {
  constructor(details: NonNullable<ApiFailure["error"]["details"]>) {
    super(400, "VALIDATION_ERROR", "Request validation failed.", details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(code: "UNAUTHORIZED" | "INVALID_CREDENTIALS" = "UNAUTHORIZED") {
    super(
      401,
      code,
      code === "INVALID_CREDENTIALS" ? "Invalid email or password." : "Authentication required.",
    );
  }
}

export class ForbiddenError extends AppError {
  constructor() {
    super(403, "FORBIDDEN", "You do not have access to this resource.");
  }
}

export class ConflictError extends AppError {
  constructor() {
    super(409, "EMAIL_ALREADY_EXISTS", "An account already exists for this email.");
  }
}

export class NotFoundError extends AppError {
  constructor(
    code: "RESOURCE_NOT_FOUND" | "NOT_FOUND" = "RESOURCE_NOT_FOUND",
    message = "Resource not found.",
  ) {
    super(404, code, message);
  }
}

export class SchedulingConflictError extends AppError {
  constructor(
    code:
      | "SERVICE_INACTIVE"
      | "SLOT_IN_PAST"
      | "SLOT_OVERLAP"
      | "SLOT_HAS_BOOKINGS"
      | "SLOT_HAS_HISTORY"
      | "CONCURRENT_MODIFICATION",
    message: string,
    options?: ErrorOptions,
  ) {
    super(409, code, message, undefined, options);
  }
}

export class BookingConflictError extends AppError {
  constructor(
    code:
      | "SLOT_INACTIVE"
      | "SLOT_ALREADY_BOOKED"
      | "INVALID_BOOKING_TRANSITION"
      | "BOOKING_TIME_RESTRICTION",
    message: string,
    options?: ErrorOptions,
  ) {
    super(409, code, message, undefined, options);
  }
}
