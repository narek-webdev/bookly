import { dateRangeQuerySchema, type DateRangeQueryDTO } from "@bookly/shared";
import { useState } from "react";
import { dateBounds } from "./format";
import { Button, Field, InlineError } from "./ui";

export function DateFilter({ apply }: { apply: (range: DateRangeQueryDTO | undefined) => void }) {
  const [from, setFrom] = useState("");
  const [through, setThrough] = useState("");
  const [error, setError] = useState("");
  return (
    <form
      className="date-filter"
      onSubmit={(event) => {
        event.preventDefault();
        if (!from && !through) {
          setError("");
          apply(undefined);
          return;
        }
        const parsed = dateRangeQuerySchema.safeParse(dateBounds(from, through));
        if (parsed.success) {
          setError("");
          apply(parsed.data);
        } else {
          setError("Choose both dates in order, spanning at most 31 days.");
        }
      }}
    >
      <Field label="Appointment from">
        {(props) => (
          <input
            {...props}
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        )}
      </Field>
      <Field label="Appointment through">
        {(props) => (
          <input
            {...props}
            type="date"
            value={through}
            onChange={(event) => setThrough(event.target.value)}
          />
        )}
      </Field>
      <div className="actions">
        <Button variant="secondary" type="submit">
          Apply dates
        </Button>
        <Button
          variant="quiet"
          onClick={() => {
            setFrom("");
            setThrough("");
            setError("");
            apply(undefined);
          }}
        >
          Clear dates
        </Button>
      </div>
      <InlineError>{error}</InlineError>
    </form>
  );
}
