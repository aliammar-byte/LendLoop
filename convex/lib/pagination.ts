import type { PaginationOptions } from "convex/server";

export function boundedPage(options: PaginationOptions): PaginationOptions {
  const requested = Number.isSafeInteger(options.numItems) ? options.numItems : 1;
  return { ...options, numItems: Math.min(Math.max(requested, 1), 20) };
}
