/**
 * Validates whether a string is a recognized IANA timezone identifier.
 */
export function isValidIanaTimezone(timeZone: string): boolean {
  if (!timeZone || typeof timeZone !== "string") return false;
  try {
    Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns the current calendar date (YYYY-MM-DD) in the given IANA timezone.
 */
export function getTodayInTimezone(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;

  return `${year}-${month}-${day}`;
}

/**
 * Checks whether a YYYY-MM-DD date string represents a valid calendar date.
 */
export function isValidCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function getWallClockAsUtcMs(utcMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(utcMs));

  const getNum = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? "0");

  return Date.UTC(
    getNum("year"),
    getNum("month") - 1,
    getNum("day"),
    getNum("hour"),
    getNum("minute"),
    getNum("second"),
    999
  );
}

/**
 * Calculates the UTC Date representing 23:59:59.999 of `workDate` (YYYY-MM-DD)
 * in the gig's `workTimezone` IANA timezone.
 */
export function computeWorkDateExpiryUtc(
  workDate: string,
  workTimezone: string
): Date {
  if (!isValidCalendarDate(workDate)) {
    throw new Error("Invalid workDate format.");
  }
  if (!isValidIanaTimezone(workTimezone)) {
    throw new Error("Invalid IANA workTimezone.");
  }

  const [year, month, day] = workDate.split("-").map(Number);
  const targetWallUtc = Date.UTC(year, month - 1, day, 23, 59, 59, 999);

  // First pass
  const offset1 = getWallClockAsUtcMs(targetWallUtc, workTimezone) - targetWallUtc;
  let candidate = targetWallUtc - offset1;

  // Second pass to handle DST boundaries accurately
  const offset2 = getWallClockAsUtcMs(candidate, workTimezone) - candidate;
  candidate = targetWallUtc - offset2;

  return new Date(candidate);
}
