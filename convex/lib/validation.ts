import { fail } from "./errors";

const DAY_MS = 86_400_000;

export function cleanText(value: string, field: string, min: number, max: number): string {
  const result = value.trim().replace(/\s+/g, " ");
  if (result.length < min || result.length > max) {
    fail("INVALID_INPUT", `${field} must be between ${min} and ${max} characters.`);
  }
  return result;
}

export function validateDateRange(startDate: number, endDate: number, now = Date.now()): void {
  if (!Number.isSafeInteger(startDate) || !Number.isSafeInteger(endDate)) {
    fail("INVALID_INPUT", "Dates must be valid timestamps.");
  }
  if (startDate < now - DAY_MS) fail("INVALID_INPUT", "The start date cannot be in the past.");
  if (endDate < startDate)
    fail("INVALID_INPUT", "The end date must be on or after the start date.");
  if (endDate - startDate > 30 * DAY_MS) fail("INVALID_INPUT", "A loan cannot exceed 30 days.");
}

export function rangesOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}
