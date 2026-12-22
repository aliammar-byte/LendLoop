import type { Doc } from "../_generated/dataModel";

type LoanDates = Pick<Doc<"loanRequests">, "status" | "startDate" | "endDate">;

export function isOverdueUnreturned(loan: LoanDates, now: number): boolean {
  return loan.status === "approved" && loan.endDate < now;
}

export function availabilityForLoans(
  loans: readonly LoanDates[],
  now: number,
): "available" | "reserved" | "overdue" {
  if (loans.some((loan) => isOverdueUnreturned(loan, now))) return "overdue";
  if (loans.some((loan) => loan.status === "approved" && loan.startDate <= now)) {
    return "reserved";
  }
  return "available";
}
