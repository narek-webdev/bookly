import {
  AlertCircle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  X,
} from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type ComponentProps,
  type ReactNode,
} from "react";
import { Link } from "react-router-dom";
import type { BookingStatus, PaginatedDTO } from "@bookly/shared";
import { apiError } from "./api";

type Variant = "primary" | "secondary" | "danger" | "quiet";

export function Button({
  variant = "primary",
  busy,
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={`button button-${variant} ${className}`}
      disabled={props.disabled || busy}
      aria-busy={busy || undefined}
    >
      {busy && <LoaderCircle className="animate-spin" size={17} aria-hidden />} {children}
    </button>
  );
}
export function ButtonLink({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={`button button-${variant} ${className}`} {...props} />;
}
export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>;
}
export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: (props: {
    id: string;
    "aria-invalid"?: true;
    "aria-describedby"?: string;
  }) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": error || hint ? `${id}-message` : undefined,
      })}
      {(error || hint) && (
        <span id={`${id}-message`} className={error ? "field-error" : "muted text-sm"}>
          {error ?? hint}
        </span>
      )}
    </div>
  );
}
export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </header>
  );
}
export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: string }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}
const statuses = {
  PENDING: ["Pending", "amber"],
  CONFIRMED: ["Confirmed", "green"],
  COMPLETED: ["Completed", "blue"],
  CANCELLED: ["Cancelled", "neutral"],
} as const;
export function StatusBadge({ status }: { status: BookingStatus }) {
  return <Badge tone={statuses[status][1]}>{statuses[status][0]}</Badge>;
}
export function StatusOptions() {
  return Object.entries(statuses).map(([key, [label]]) => (
    <option key={key} value={key}>
      {label}
    </option>
  ));
}
export function Loading({ count = 1, label = "Loading" }: { count?: number; label?: string }) {
  return (
    <div className={count > 1 ? "cards" : ""} role="status">
      <span className="sr-only">{label}</span>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton" aria-hidden />
      ))}
    </div>
  );
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <CalendarDays size={24} aria-hidden />
      <h2>{title}</h2>
      {children && <div className="muted">{children}</div>}
    </div>
  );
}
export function InlineError({ children }: { children: ReactNode }) {
  return children ? (
    <p className="inline-error" role="alert">
      <AlertCircle size={18} aria-hidden />
      {children}
    </p>
  ) : null;
}
export function ErrorState({ error, retry }: { error: unknown; retry?: () => unknown }) {
  return (
    <div className="empty">
      <AlertCircle size={24} aria-hidden />
      <h2>Something went wrong</h2>
      <p className="muted" role="alert">
        {apiError(error).message}
      </p>
      {retry && (
        <Button variant="secondary" onClick={() => void retry()}>
          Try again
        </Button>
      )}
    </div>
  );
}
export function Pagination({
  data,
  change,
  busy,
}: {
  data: Pick<PaginatedDTO<unknown>, "page" | "pageSize" | "hasNextPage" | "items">;
  change: (page: number) => void;
  busy?: boolean;
}) {
  const { page, pageSize, hasNextPage, items } = data;
  return (
    <nav className="pagination" aria-label="Pagination">
      <span className="muted text-sm">
        Page {page}
        {items.length > 0 &&
          ` · ${(page - 1) * pageSize + 1}–${(page - 1) * pageSize + items.length}`}
      </span>
      <div className="actions">
        <Button variant="secondary" disabled={busy || page === 1} onClick={() => change(page - 1)}>
          <ChevronLeft size={16} aria-hidden /> Previous
        </Button>
        <Button
          variant="secondary"
          disabled={busy || !hasNextPage || page === 10_000}
          onClick={() => change(page + 1)}
        >
          Next <ChevronRight size={16} aria-hidden />
        </Button>
      </div>
    </nav>
  );
}
export function Table({
  headings,
  children,
  label,
}: {
  headings: string[];
  children: ReactNode;
  label: string;
}) {
  return (
    <div className="table-scroll" role="region" aria-label={label} tabIndex={0}>
      <table>
        <thead>
          <tr>
            {headings.map((heading) => (
              <th key={heading} scope="col">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
export function Dialog({
  title,
  close,
  busy,
  children,
}: {
  title: string;
  close: () => void;
  busy?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={heading}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="dialog-top">
        <h2 id={heading}>{title}</h2>
        <Button variant="quiet" aria-label="Close dialog" disabled={busy} onClick={close}>
          <X size={20} aria-hidden />
        </Button>
      </div>
      {children}
    </dialog>
  );
}
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  action,
  close,
  busy,
  error,
  danger,
}: {
  title: string;
  children: ReactNode;
  confirmLabel: string;
  action: () => void;
  close: () => void;
  busy?: boolean;
  error?: string;
  danger?: boolean;
}) {
  return (
    <Dialog title={title} close={close} busy={busy}>
      <div className="stack">
        <div className="muted">{children}</div>
        <InlineError>{error}</InlineError>
        <div className="actions justify-end">
          <Button variant="secondary" disabled={busy} onClick={close}>
            Go back
          </Button>
          <Button variant={danger ? "danger" : "primary"} busy={busy} onClick={action}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
