import type { GenericDatabaseReader } from "convex/server";
import type { DataModel, Doc, Id } from "../_generated/dataModel";
import { availabilityForLoans } from "./availability";

type Reservation = NonNullable<Doc<"tools">["approvedReservations"]>[number];

// Existing listings have no snapshot until the one-time backfill runs.
export async function legacyReservations(
  db: GenericDatabaseReader<DataModel>,
  tools: readonly Doc<"tools">[],
): Promise<Map<Id<"tools">, Reservation[]>> {
  const legacyIds = new Set(
    tools.filter((tool) => !tool.approvedReservations).map((tool) => tool._id),
  );
  const reservations = new Map<Id<"tools">, Reservation[]>();
  if (legacyIds.size === 0) return reservations;

  const loans = await db
    .query("loanRequests")
    .withIndex("by_status_end_date", (query) => query.eq("status", "approved"))
    .take(1000);
  if (loans.length === 1000) {
    throw new Error("Legacy reservation backfill is required before browsing can continue.");
  }
  for (const loan of loans) {
    if (!legacyIds.has(loan.toolId)) continue;
    const current = reservations.get(loan.toolId) ?? [];
    current.push({ loanId: loan._id, startDate: loan.startDate, endDate: loan.endDate });
    reservations.set(loan.toolId, current);
  }
  return reservations;
}

export function toolAvailability(
  tool: Doc<"tools">,
  legacy: Map<Id<"tools">, Reservation[]>,
  now: number,
) {
  const reservations = tool.approvedReservations ?? legacy.get(tool._id) ?? [];
  return availabilityForLoans(
    reservations.map((reservation) => ({ ...reservation, status: "approved" as const })),
    now,
  );
}
