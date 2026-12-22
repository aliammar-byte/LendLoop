import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"]);
const day = 86_400_000;

async function setup() {
  const t = convexTest(schema, modules);
  const lender = t.withIdentity({ subject: "lender", tokenIdentifier: "test|lender" });
  const borrower = t.withIdentity({ subject: "borrower", tokenIdentifier: "test|borrower" });
  const other = t.withIdentity({ subject: "other", tokenIdentifier: "test|other" });
  await lender.mutation(api.users.syncCurrent, { name: "Tool Lender" });
  await borrower.mutation(api.users.syncCurrent, { name: "Tool Borrower" });
  await other.mutation(api.users.syncCurrent, { name: "Other Neighbor" });
  const toolId = await lender.mutation(api.tools.create, {
    name: "Electric drill",
    category: "power-tools",
    condition: "good",
    description: "Drill with charged battery",
    location: "North Park",
  });
  return { t, lender, borrower, other, toolId };
}

describe("borrowing lifecycle", () => {
  it("rejects invalid dates, self borrowing, overlapping requests and unauthorized decisions", async () => {
    const { t, lender, borrower, other, toolId } = await setup();
    const startDate = Date.now() + 2 * day;
    const endDate = startDate + day;
    await expect(
      lender.mutation(api.loans.request, { toolId, startDate, endDate }),
    ).rejects.toThrow("cannot borrow your own tool");
    await expect(
      borrower.mutation(api.loans.request, { toolId, startDate: Date.now() - 2 * day, endDate }),
    ).rejects.toThrow("start date cannot be in the past");
    await expect(
      borrower.mutation(api.loans.request, { toolId, startDate: endDate, endDate: startDate }),
    ).rejects.toThrow("end date must be on or after");
    const loanId = await borrower.mutation(api.loans.request, { toolId, startDate, endDate });
    await expect(
      borrower.mutation(api.loans.request, { toolId, startDate, endDate }),
    ).rejects.toThrow("overlap");
    await expect(
      other.mutation(api.loans.respond, { loanId, decision: "approved" }),
    ).rejects.toThrow("Only the lender");
    await lender.mutation(api.loans.respond, { loanId, decision: "declined" });
    expect((await borrower.query(api.loans.dashboard, {})).myRequests[0]?.status).toBe("declined");
    const approvedId = await borrower.mutation(api.loans.request, { toolId, startDate, endDate });
    await lender.mutation(api.loans.respond, { loanId: approvedId, decision: "approved" });
    await expect(other.mutation(api.loans.markReturned, { loanId: approvedId })).rejects.toThrow(
      "Only people involved",
    );
    await borrower.mutation(api.loans.markReturned, { loanId: approvedId });
    expect(
      (await lender.query(api.loans.dashboard, {})).incoming.find((loan) => loan._id === approvedId)
        ?.status,
    ).toBe("returned");
    await expect(borrower.mutation(api.loans.markReturned, { loanId: approvedId })).rejects.toThrow(
      "Only approved loans",
    );
    expect(
      (
        await t.query(api.tools.listPublicPage, {
          paginationOpts: { cursor: null, numItems: 100 },
        })
      ).page,
    ).toHaveLength(1);
  });

  it("preserves owner-only edits and admin-only moderation", async () => {
    const { t, lender, borrower, toolId } = await setup();
    const input = {
      toolId,
      name: "Electric drill",
      category: "power-tools" as const,
      condition: "good" as const,
      description: "Drill with charged battery",
      location: "Riverside",
    };
    await expect(borrower.mutation(api.tools.update, input)).rejects.toThrow("only edit your own");
    await expect(borrower.mutation(api.tools.remove, { toolId })).rejects.toThrow(
      "only manage your own",
    );
    await expect(
      borrower.query(api.users.listForAdminPage, {
        paginationOpts: { cursor: null, numItems: 100 },
      }),
    ).rejects.toThrow("Administrator");
    await lender.mutation(api.tools.update, input);
    expect(
      (
        await lender.query(api.tools.listAuthenticatedPage, {
          scope: "all",
          paginationOpts: { cursor: null, numItems: 100 },
        })
      ).page.find((tool) => tool._id === toolId)?.location,
    ).toBe("Riverside");
    await lender.mutation(api.tools.remove, { toolId });
    expect(
      (
        await t.query(api.tools.listPublicPage, {
          paginationOpts: { cursor: null, numItems: 100 },
        })
      ).page,
    ).toEqual([]);
  });
});
