import type { Id } from "../../../convex/_generated/dataModel";

export interface CurrentUser {
  _id: Id<"users">;
  name: string;
  email?: string;
  role: "admin" | "user";
  trustedLender: boolean;
}

export interface Tool {
  _id: Id<"tools">;
  ownerId: Id<"users">;
  name: string;
  category: string;
  condition: string;
  description: string;
  availability: "available" | "reserved";
  owner: { _id: Id<"users">; name: string; trustedLender: boolean } | null;
}

export interface Activity {
  _id: Id<"automationActivity">;
  type: string;
  status: "queued" | "sent" | "failed";
  occurredAt: number;
  detail: string;
}

export interface Loan {
  _id: Id<"loanRequests">;
  toolId: Id<"tools">;
  borrowerId: Id<"users">;
  lenderId: Id<"users">;
  startDate: number;
  endDate: number;
  status: "pending" | "approved" | "declined" | "returned";
  toolName: string;
  borrowerName: string;
  lenderName: string;
  activity: Activity[];
}

export interface DashboardLoans {
  myRequests: Loan[];
  incoming: Loan[];
  allLoans: Loan[];
}
