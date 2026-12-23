export const EVENT_TIMEZONE = "Africa/Lagos";

const TIMEZONE_LABELS: Record<string, string> = {
  "Africa/Lagos": "WAT",
  "Africa/Porto-Novo": "WAT",
  "Africa/Accra": "GMT",
  "Africa/Abidjan": "GMT",
  "Africa/Johannesburg": "SAST",
  "Africa/Nairobi": "EAT",
  "Europe/London": "UK time",
  "America/New_York": "ET",
};

/** Short human label for an IANA timezone, e.g. Africa/Lagos -> WAT. */
export function timezoneLabel(timeZone = EVENT_TIMEZONE): string {
  return (
    TIMEZONE_LABELS[timeZone] ??
    timeZone.split("/").pop()?.replaceAll("_", " ") ??
    "local time"
  );
}

const longDate = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: EVENT_TIMEZONE,
});

const shortDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: EVENT_TIMEZONE,
});

const timeOnly = new Intl.DateTimeFormat("en-GB", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: EVENT_TIMEZONE,
});

const dateTime = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: EVENT_TIMEZONE,
});

export function formatEventDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Date to be announced";
  return `${longDate.format(date)} · ${timeOnly.format(date)}`;
}

/** Event start time with a timezone label, e.g. "1:00 pm WAT". */
export function formatEventTime(
  value: string | Date,
  timeZone = EVENT_TIMEZONE,
): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "Time to be announced";
  const time = new Intl.DateTimeFormat("en-GB", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone,
  }).format(date);
  return `${time} ${timezoneLabel(timeZone)}`;
}

/** Compact numeric date for the hero, e.g. "22 · 05 · 27". */
export function formatEventBadge(
  value: string | Date,
  timeZone = EVENT_TIMEZONE,
): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "Date to be announced";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    timeZone,
  })
    .format(date)
    .replaceAll("/", " · ");
}

/** Short calendar date in the event timezone, e.g. "22 May 2027". */
export function formatEventDay(
  value: string | Date,
  timeZone = EVENT_TIMEZONE,
): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "Date to be announced";
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone,
  }).format(date);
}

/** Calendar year in the event timezone. */
export function formatEventYear(
  value: string | Date,
  timeZone = EVENT_TIMEZONE,
): number {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return new Date().getFullYear();
  return Number(
    new Intl.DateTimeFormat("en-GB", { year: "numeric", timeZone }).format(date),
  );
}

export function formatDateLong(iso: string | Date): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return "—";
  return longDate.format(date);
}

export function formatDateShort(iso: string | Date): string {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return "—";
  return shortDate.format(date);
}

export function formatDateTime(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  const date = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return "—";
  return dateTime.format(date);
}

/** Parse a date-only value (`YYYY-MM-DD`) without timezone drift. */
export function parseDateOnly(value: string): Date {
  return new Date(`${value}T12:00:00Z`);
}

export function formatDueDate(value: string): string {
  return formatDateShort(parseDateOnly(value));
}

export function daysUntil(value: string | Date, now = new Date()): number {
  const target = typeof value === "string" ? new Date(value) : value;
  return Math.ceil((target.getTime() - now.getTime()) / 86_400_000);
}

export function monthYear(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    month: "short",
    year: "numeric",
    timeZone: EVENT_TIMEZONE,
  }).format(date);
}
