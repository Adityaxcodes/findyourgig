import { describe, expect, it } from "vitest";
import {
  computeWorkDateExpiryUtc,
  getTodayInTimezone,
  isValidCalendarDate,
  isValidIanaTimezone,
} from "../../src/utils/timezone.js";

describe("timezone utilities", () => {
  it("validates IANA timezones", () => {
    expect(isValidIanaTimezone("Asia/Kolkata")).toBe(true);
    expect(isValidIanaTimezone("America/New_York")).toBe(true);
    expect(isValidIanaTimezone("Invalid/Timezone")).toBe(false);
    expect(isValidIanaTimezone("")).toBe(false);
  });

  it("validates calendar dates strictly", () => {
    expect(isValidCalendarDate("2026-12-06")).toBe(true);
    expect(isValidCalendarDate("2024-02-29")).toBe(true); // leap year
    expect(isValidCalendarDate("2025-02-29")).toBe(false); // non-leap year
    expect(isValidCalendarDate("2026-13-01")).toBe(false);
    expect(isValidCalendarDate("12-06-2026")).toBe(false);
  });

  it("formats today in a given timezone", () => {
    const fixed = new Date("2026-06-15T20:00:00.000Z"); // 2026-06-16 01:30 IST
    expect(getTodayInTimezone("UTC", fixed)).toBe("2026-06-15");
    expect(getTodayInTimezone("Asia/Kolkata", fixed)).toBe("2026-06-16");
  });

  it("computes end-of-day UTC expiry in Asia/Kolkata (+05:30)", () => {
    const expiry = computeWorkDateExpiryUtc("2026-12-06", "Asia/Kolkata");
    // 2026-12-06 23:59:59.999 IST == 2026-12-06 18:29:59.999 UTC
    expect(expiry.toISOString()).toBe("2026-12-06T18:29:59.999Z");
  });

  it("throws on invalid date or timezone", () => {
    expect(() => computeWorkDateExpiryUtc("2026-02-30", "Asia/Kolkata")).toThrow();
    expect(() => computeWorkDateExpiryUtc("2026-12-06", "Bad/Zone")).toThrow();
  });
});
