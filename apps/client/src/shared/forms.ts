import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { apiError } from "./api";

export function applyFieldErrors<T extends FieldValues>(
  error: unknown,
  fields: readonly Path<T>[],
  setError: UseFormSetError<T>,
) {
  const failure = apiError(error);
  for (const detail of failure.fields) {
    const field = fields.find((name) => detail.field === name || detail.field === `body.${name}`);
    if (field) setError(field, { type: "server", message: detail.message });
  }
  return failure;
}
