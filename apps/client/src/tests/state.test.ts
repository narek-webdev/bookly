import { describe, expect, it } from "vitest";
import {
  bookingDraft,
  resetBookingDraft,
  selectDate,
  selectService,
  selectSlot,
} from "../features/bookings/bookingDraft";
import {
  businessFields,
  businessInstant,
  dateBounds,
  formatDate,
  formatPrice,
  formatTime,
} from "../shared/format";

describe("booking draft", () => {
  const initial = bookingDraft(undefined, { type: "init" });
  const service = bookingDraft(initial, selectService("service"));
  const date = bookingDraft(service, selectDate("2027-01-12"));
  const slot = bookingDraft(date, selectSlot("slot"));

  it("stores serializable service, date and slot selections", () => {
    expect(initial).toEqual({ serviceId: null, date: null, slotId: null });
    expect(slot).toEqual({ serviceId: "service", date: "2027-01-12", slotId: "slot" });
    expect(bookingDraft(slot, selectDate("2027-01-12"))).toBe(slot);
  });

  it("clears incompatible selections and resets the draft", () => {
    expect(bookingDraft(slot, selectDate("2027-01-13"))).toEqual({ ...date, date: "2027-01-13" });
    expect(bookingDraft(slot, selectService("other"))).toEqual({ ...initial, serviceId: "other" });
    expect(bookingDraft(slot, resetBookingDraft())).toEqual(initial);
  });
});

describe("Yerevan and AMD formatting", () => {
  it("displays the rollover instant in the business timezone", () => {
    expect(formatDate("2027-01-01T20:00:00Z")).toBe("2 Jan 2027");
    expect(formatTime("2027-01-01T20:00:00Z")).toBe("00:00");
    expect(businessFields("2027-01-01T19:59:00Z")).toMatchObject({
      date: "2027-01-01",
      time: "23:59",
    });
  });

  it("returns half-open UTC boundaries across year end", () => {
    expect(dateBounds("2026-12-31", "2027-01-01")).toEqual({
      from: "2026-12-30T20:00:00.000Z",
      to: "2027-01-01T20:00:00.000Z",
    });
    expect(businessInstant("2027-01-02", "09:30")).toBe("2027-01-02T05:30:00.000Z");
    expect(businessInstant("2027-02-29")).toBeUndefined();
    expect(businessInstant("2027-01-02", "24:00")).toBeUndefined();
  });

  it("retains representable fractional AMD prices for display", () => {
    expect(formatPrice("1200.50").replace(/\s/g, " ")).toBe("AMD 1,200.5");
    expect(formatPrice("99999999.99")).toContain("99,999,999.99");
  });
});
