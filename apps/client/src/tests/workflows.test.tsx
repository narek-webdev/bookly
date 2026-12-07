// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import type { AdminBookingDTO, BookingDTO, ServiceDTO, UserDTO } from "@bookly/shared";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AppRoutes } from "../app/router";
import { createStore } from "../app/store";
import { selectService } from "../features/bookings/bookingDraft";
import { addDays, businessFields, businessInstant } from "../shared/format";
import { Notifications } from "../shared/notifications";

const serviceId = "90d88e9d-2f07-435f-9989-fbacd36f00cf";
const slotId = "7f2d08cf-bbf5-42ef-9b2c-0d67c2d4d851";
const date = addDays(businessFields().date, 1);
const startTime = businessInstant(date, "10:00")!;
const endTime = businessInstant(date, "11:00")!;
const user: UserDTO = {
  id: "customer",
  firstName: "Casey",
  lastName: "Client",
  email: "casey@example.test",
  role: "CUSTOMER",
  createdAt: startTime,
  updatedAt: startTime,
};
const service: ServiceDTO = {
  id: serviceId,
  name: "Salon consultation",
  description: "Discuss your next appointment.",
  durationMinutes: 60,
  price: "1200.00",
  isActive: true,
  createdAt: startTime,
  updatedAt: startTime,
};
const booking: BookingDTO = {
  id: slotId,
  service,
  slot: { id: slotId, startTime, endTime },
  status: "PENDING",
  priceAtBooking: "1300.50",
  cancelledAt: null,
  createdAt: startTime,
  updatedAt: startTime,
};
const admin = { ...user, id: "admin", firstName: "Alex", role: "ADMIN" } as const;
const dashboard = {
  totalBookings: 0,
  pendingBookings: 0,
  confirmedBookings: 0,
  cancelledBookings: 0,
  completedBookings: 0,
  activeServices: 0,
};

const ok = (data: unknown) => Response.json({ success: true, data });
const fail = (status: number, code: string, message: string) =>
  Response.json({ success: false, error: { code, message } }, { status });
const unauthorized = () => fail(401, "UNAUTHORIZED", "Authentication required.");
const page = (items: unknown[], index = 1, hasNextPage = false) =>
  ok({ items, page: index, pageSize: 10, hasNextPage });

type Network = (
  path: string,
  request: Request,
  search: URLSearchParams,
) => Response | Promise<Response>;

function open(path: string, network: Network, account: UserDTO | null = null) {
  const OriginalRequest = globalThis.Request;
  vi.stubGlobal(
    "Request",
    class extends OriginalRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(typeof input === "string" ? new URL(input, "http://bookly.test") : input, init);
      }
    },
  );
  const fetcher = vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    const endpoint = url.pathname.replace(/^\/api\/v1/, "");
    if (endpoint === "/auth/me") return account ? ok(account) : unauthorized();
    if (endpoint === "/services" || endpoint === "/admin/services") return ok([service]);
    return network(endpoint, request, url.searchParams);
  });
  vi.stubGlobal("fetch", fetcher);
  const store = createStore();
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <Notifications>
          <AppRoutes />
        </Notifications>
      </MemoryRouter>
    </Provider>,
  );
  return { store, fetcher };
}

beforeEach(() => {
  // jsdom has no top layer. Chrome exercises the native dialog separately.
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.setAttribute("open", "");
      },
    },
    close: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.removeAttribute("open");
      },
    },
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("redirects guests to sign in and rejects customers on administrator routes", async () => {
  const guest = open("/account/bookings", () => {
    throw new Error("Unexpected private request");
  });
  expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeVisible();
  expect(guest.fetcher.mock.calls.every(([request]) => request.url.endsWith("/auth/me"))).toBe(
    true,
  );
  cleanup();
  vi.unstubAllGlobals();
  open(
    "/admin/services",
    () => {
      throw new Error("Unexpected private request");
    },
    user,
  );
  expect(await screen.findByRole("heading", { name: "Access restricted" })).toBeVisible();
});

it("shows a safe login error and keeps the login form available", async () => {
  open("/login", () => fail(401, "INVALID_CREDENTIALS", "Invalid email or password."));
  const actor = userEvent.setup();
  await actor.type(await screen.findByLabelText("Email"), user.email);
  await actor.type(screen.getByLabelText("Password"), "wrong");
  await actor.click(screen.getByRole("button", { name: "Sign in" }));
  expect(await screen.findAllByText("Invalid email or password.")).toHaveLength(2);
  expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
});

it("registers without a role or a session and then opens sign in", async () => {
  open("/register", async (path, request) => {
    expect(path).toBe("/auth/register");
    expect(await request.json()).toEqual({
      firstName: "Casey",
      lastName: "Client",
      email: user.email,
      password: " test password ",
    });
    return ok(user);
  });
  const actor = userEvent.setup();
  await actor.type(await screen.findByLabelText("First name"), "Casey");
  await actor.type(screen.getByLabelText("Last name"), "Client");
  await actor.type(screen.getByLabelText("Email"), user.email);
  await actor.type(screen.getByLabelText("Password"), " test password ");
  await actor.click(screen.getByRole("button", { name: "Create account" }));
  expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeVisible();
  expect(screen.getByLabelText("Email")).toHaveValue(user.email);
});

it("waits for session resolution and distinguishes a network error from a guest", async () => {
  let rejectSession!: (reason: Error) => void;
  open("/admin", () => {
    throw new Error("Unexpected protected request");
  });
  vi.stubGlobal(
    "fetch",
    () =>
      new Promise<Response>((_resolve, reject) => {
        rejectSession = reject;
      }),
  );
  expect(screen.getByText("Checking your session")).toBeInTheDocument();
  await waitFor(() => expect(rejectSession).toBeTypeOf("function"));
  rejectSession(new Error("offline"));
  expect(await screen.findByRole("button", { name: "Try again" })).toBeVisible();
  expect(screen.queryByRole("heading", { name: "Welcome back" })).toBeNull();
  expect(screen.queryByRole("heading", { name: "Overview" })).toBeNull();
});

it("clears account caches and the draft after a successful empty logout response", async () => {
  let signedOut = false;
  const { store, fetcher } = open(
    "/account/bookings",
    (path) => {
      if (path === "/auth/logout") {
        signedOut = true;
        return new Response(null, { status: 204 });
      }
      return page([booking]);
    },
    user,
  );
  vi.stubGlobal("fetch", (request: Request) =>
    signedOut && request.url.endsWith("/auth/me")
      ? Promise.resolve(unauthorized())
      : fetcher(request),
  );
  expect(await screen.findByRole("heading", { name: service.name })).toBeVisible();
  store.dispatch(selectService(serviceId));
  await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
  expect(await screen.findByText("Signed out.")).toBeVisible();
  expect(store.getState().bookingDraft.serviceId).toBeNull();
  expect(
    Object.keys(store.getState().api.queries).some((key) => key.startsWith("myBookings")),
  ).toBe(false);
});

it.each([false, true])(
  "books the selected slot and handles stale availability (conflict %s)",
  async (conflict) => {
    let attempts = 0;
    let selectedDayReads = 0;
    const { store } = open(
      `/book/${serviceId}`,
      async (path, request, params) => {
        if (path === `/services/${serviceId}`) return ok(service);
        if (path.endsWith("/slots")) {
          if (params.get("from") !== businessInstant(date)) return ok([]);
          expect(params.get("to")).toBe(businessInstant(addDays(date, 1)));
          selectedDayReads++;
          return ok(conflict && attempts ? [] : [booking.slot]);
        }
        expect(path).toBe("/bookings");
        expect(request.method).toBe("POST");
        expect(await request.json()).toEqual({ slotId });
        attempts++;
        return conflict ? fail(409, "SLOT_ALREADY_BOOKED", "Slot unavailable.") : ok(booking);
      },
      user,
    );
    const dateInput = await screen.findByLabelText("Appointment date");
    const confirm = screen.getByRole("button", { name: "Confirm booking" });
    expect(confirm).toBeDisabled();
    fireEvent.change(dateInput, { target: { value: date } });
    await userEvent.click(await screen.findByRole("radio", { name: "10:00" }));
    await userEvent.click(confirm);
    if (conflict) {
      expect(await screen.findByRole("heading", { name: "No times available" })).toBeVisible();
      expect(screen.getAllByText(/Someone just booked/).length).toBeGreaterThan(0);
      expect(store.getState().bookingDraft).toEqual({ serviceId, date, slotId: null });
      expect(selectedDayReads).toBe(2);
    } else {
      expect(
        await screen.findByRole("heading", { name: "Appointment request sent" }),
      ).toBeVisible();
      expect(screen.getByText("Pending")).toBeVisible();
      expect(screen.getByText(/1,300.5/)).toBeVisible();
      expect(store.getState().bookingDraft.serviceId).toBeNull();
    }
    expect(attempts).toBe(1);
  },
);

it("cancels an upcoming booking and refreshes history", async () => {
  let cancelled = false;
  open(
    "/account/bookings",
    (path, request) => {
      if (path === `/bookings/${slotId}/cancel`) {
        expect(request.method).toBe("PATCH");
        cancelled = true;
        return ok({ ...booking, status: "CANCELLED", cancelledAt: startTime });
      }
      return page([{ ...booking, status: cancelled ? "CANCELLED" : "PENDING" }]);
    },
    user,
  );
  await userEvent.click(await screen.findByRole("button", { name: "Cancel booking" }));
  await userEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel booking" }),
  );
  expect(await screen.findByText("Cancelled", { selector: "span" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Cancel booking" })).toBeNull();
});

it.each([0, 7])("renders administrator dashboard counts (%s)", async (count) => {
  open(
    "/admin",
    (path, _request, params) => {
      if (path === "/admin/dashboard")
        return ok({ ...dashboard, totalBookings: count, pendingBookings: count });
      expect(params.get("limit")).toBe("5");
      return page([]);
    },
    admin,
  );
  expect(await screen.findByRole("heading", { name: "Overview" })).toBeVisible();
  expect(
    within((await screen.findByText("Total bookings")).parentElement!).getByText(String(count)),
  ).toBeVisible();
  expect(await screen.findByRole("heading", { name: "No bookings yet" })).toBeVisible();
});

it("uses limit pagination and limits transition actions to eligible states", async () => {
  const entry: AdminBookingDTO = { ...booking, customer: user };
  open(
    "/admin/bookings",
    (_path, _request, params) => {
      expect(params.get("limit")).toBe("10");
      const index = Number(params.get("page"));
      return page([index === 1 ? entry : { ...entry, status: "COMPLETED" }], index, index === 1);
    },
    admin,
  );
  const table = await screen.findByRole("table");
  expect(within(table).getByRole("button", { name: "Confirm" })).toBeEnabled();
  expect(within(table).getByRole("button", { name: "Cancel" })).toBeEnabled();
  expect(within(table).queryByRole("button", { name: "Complete" })).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(await screen.findByText("Completed", { selector: "span" })).toBeVisible();
  expect(within(screen.getByRole("table")).getAllByRole("button")).toHaveLength(1);
});

it("rejects excessive duration and price precision in the service form", async () => {
  open(
    "/admin/services?create=1",
    () => {
      throw new Error("Unexpected service mutation");
    },
    admin,
  );
  const dialog = await screen.findByRole("dialog");
  const actor = userEvent.setup();
  await actor.type(within(dialog).getByLabelText("Service name"), "Consultation");
  await actor.type(within(dialog).getByLabelText("Description"), "A consultation");
  await actor.type(within(dialog).getByLabelText("Duration (minutes)"), "1441");
  await actor.type(within(dialog).getByLabelText("Price (AMD)"), "10.123");
  await actor.click(within(dialog).getByRole("button", { name: "Create service" }));
  await waitFor(() => expect(within(dialog).getByLabelText("Duration (minutes)")).toBeInvalid());
  expect(within(dialog).getByLabelText("Price (AMD)")).toBeInvalid();
});

it("rejects a time slot in the past before sending a mutation", async () => {
  open(
    "/admin/slots",
    (_path, request) => {
      expect(request.method).toBe("GET");
      return page([]);
    },
    admin,
  );
  const create = await screen.findByRole("button", { name: "Create slot" });
  await waitFor(() => expect(create).toBeEnabled());
  await userEvent.click(create);
  const dialog = screen.getByRole("dialog");
  await userEvent.selectOptions(within(dialog).getByLabelText("Service"), serviceId);
  fireEvent.change(within(dialog).getByLabelText("Date (Yerevan)"), {
    target: { value: "2000-01-01" },
  });
  fireEvent.change(within(dialog).getByLabelText("Start time (Yerevan)"), {
    target: { value: "12:00" },
  });
  await userEvent.click(within(dialog).getByRole("button", { name: "Create slot" }));
  expect(await within(dialog).findByText("The start time must be in the future.")).toBeVisible();
});
