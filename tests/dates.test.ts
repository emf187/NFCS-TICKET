import { describe, expect, it } from "vitest";
import {
  formatEventBadge,
  formatEventDate,
  formatEventDay,
  formatEventTime,
  formatEventYear,
  timezoneLabel,
} from "@/lib/dates";

describe("event date and time formatting", () => {
  it("renders the seeded event in the event timezone", () => {
    const date = "2027-05-22T19:00:00+01:00";
    expect(formatEventBadge(date)).toBe("22 · 05 · 27");
    expect(formatEventTime(date)).toBe("7:00 pm WAT");
    expect(formatEventDay(date)).toBe("22 May 2027");
    expect(formatEventYear(date)).toBe(2027);
    expect(formatEventDate(date)).toBe("Saturday, 22 May 2027 · 7:00 pm");
  });

  it("renders the 1pm start time in the event timezone", () => {
    const date = "2027-05-22T13:00:00+01:00";
    expect(formatEventTime(date)).toBe("1:00 pm WAT");
    expect(formatEventDate(date)).toBe("Saturday, 22 May 2027 · 1:00 pm");
  });

  it("follows an admin change of date, time and timezone", () => {
    const moved = "2028-01-09T20:30:00+01:00";
    expect(formatEventBadge(moved)).toBe("09 · 01 · 28");
    expect(formatEventTime(moved)).toBe("8:30 pm WAT");
    expect(formatEventDay(moved)).toBe("9 Jan 2028");
    expect(formatEventYear(moved)).toBe(2028);
    expect(formatEventTime(moved, "Africa/Johannesburg")).toBe("9:30 pm SAST");
  });

  it("degrades safely for an invalid date", () => {
    expect(formatEventBadge("not-a-date")).toBe("Date to be announced");
    expect(formatEventTime("not-a-date")).toBe("Time to be announced");
    expect(formatEventDay("not-a-date")).toBe("Date to be announced");
  });

  it("labels common timezones and falls back to the city", () => {
    expect(timezoneLabel("Africa/Lagos")).toBe("WAT");
    expect(timezoneLabel("Europe/London")).toBe("UK time");
    expect(timezoneLabel("Pacific/Auckland")).toBe("Auckland");
  });
});
