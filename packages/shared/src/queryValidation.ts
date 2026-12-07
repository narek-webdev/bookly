import { z } from "zod";

export const instantSchema = z.iso
  .datetime({ offset: true })
  .refine((value) => Number.isFinite(Date.parse(value)) && !/\.\d{4}/.test(value), {
    message: "Expected a valid timestamp with at most millisecond precision.",
  });

export const rangeFields = { from: instantSchema, to: instantSchema };
export const rangeIssue = {
  message: "Supply both bounds with from before to and a range of at most 31 days.",
  params: { code: "INVALID_DATE_RANGE" },
};

export function validRange({ from, to }: { from?: string | undefined; to?: string | undefined }) {
  if (from === undefined || to === undefined) return from === to;
  const span = Date.parse(to) - Date.parse(from);
  return span > 0 && span <= 31 * 86_400_000;
}

export const positiveQueryInt = (max: number) =>
  z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.number().int().max(max));
