import { ConvexError } from "convex/values";

const allowedCodes = new Set([
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "INVALID_INPUT",
  "CONFLICT",
]);

export function mutationErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ConvexError && typeof error.data === "object" && error.data !== null) {
    const data = error.data as { code?: unknown; message?: unknown };
    if (
      typeof data.code === "string" &&
      allowedCodes.has(data.code) &&
      typeof data.message === "string"
    ) {
      return data.message;
    }
  }
  return fallback;
}
