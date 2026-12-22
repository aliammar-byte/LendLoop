import { convexTest } from "convex-test";
import { describe, expect, it, vi } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"]);
const page = (cursor: string | null, numItems: number) => ({
  paginationOpts: { cursor, numItems },
});

describe("paginated catalogs and admin history", () => {
  it("keeps one reservation snapshot under concurrent overlapping approvals", async () => {
    const t = convexTest(schema, modules);
    const lender = t.withIdentity({ subject: "lender", tokenIdentifier: "test|lender" });
    const first = t.withIdentity({ subject: "first", tokenIdentifier: "test|first" });
    const second = t.withIdentity({ subject: "second", tokenIdentifier: "test|second" });
    await lender.mutation(api.users.syncCurrent, { name: "Tool Lender" });
    await first.mutation(api.users.syncCurrent, { name: "First Borrower" });
    await second.mutation(api.users.syncCurrent, { name: "Second Borrower" });
    const toolId = await lender.mutation(api.tools.create, {
      name: "Power drill",
      category: "power-tools",
      condition: "good",
      description: "A drill with a charger.",
      location: "North Park",
    });
    const startDate = Date.now() + 2 * 86_400_000;
    const endDate = startDate + 86_400_000;
    const firstLoan = await first.mutation(api.loans.request, { toolId, startDate, endDate });
    const secondLoan = await second.mutation(api.loans.request, { toolId, startDate, endDate });
    const outcomes = await Promise.allSettled([
      lender.mutation(api.loans.respond, { loanId: firstLoan, decision: "approved" }),
      lender.mutation(api.loans.respond, { loanId: secondLoan, decision: "approved" }),
    ]);
    expect(outcomes.filter((outcome) => outcome.status === "fulfilled")).toHaveLength(1);
    expect(outcomes.filter((outcome) => outcome.status === "rejected")).toHaveLength(1);
    expect((await t.run((ctx) => ctx.db.get(toolId)))?.approvedReservations).toHaveLength(1);
  });

  it("pages public tools without owner data and filters authenticated tools by indexed category and name", async () => {
    const t = convexTest(schema, modules);
    const owner = t.withIdentity({ subject: "owner", tokenIdentifier: "test|owner" });
    const neighbor = t.withIdentity({ subject: "neighbor", tokenIdentifier: "test|neighbor" });
    await owner.mutation(api.users.syncCurrent, { name: "Tool Owner" });
    await neighbor.mutation(api.users.syncCurrent, { name: "Other Neighbor" });
    for (let index = 0; index < 25; index++) {
      await owner.mutation(api.tools.create, {
        name: index === 0 ? "Cordless drill" : `Garden spade ${index}`,
        category: index === 0 ? "power-tools" : "garden",
        condition: "good",
        description: "A useful tool for neighbors.",
        location: "North Park",
      });
    }
    const first = await t.query(api.tools.listPublicPage, page(null, 10));
    const second = await t.query(api.tools.listPublicPage, page(first.continueCursor, 10));
    const third = await t.query(api.tools.listPublicPage, page(second.continueCursor, 10));
    expect(first.page).toHaveLength(10);
    expect(second.page).toHaveLength(10);
    expect(third.page).toHaveLength(5);
    expect(third.isDone).toBe(true);
    expect((await t.query(api.tools.listPublicPage, page(null, 1000))).page).toHaveLength(20);
    expect(await t.query(api.tools.listPublicAvailable, {})).toHaveLength(20);
    expect(await owner.query(api.tools.listAuthenticated, {})).toHaveLength(20);
    expect(first.page[0]).not.toHaveProperty("ownerId");
    await expect(
      t.query(api.tools.listAuthenticatedPage, { ...page(null, 10), scope: "all" }),
    ).rejects.toThrow();
    const garden = await owner.query(api.tools.listAuthenticatedPage, {
      ...page(null, 20),
      scope: "all",
      category: "garden",
    });
    expect(garden.page).toHaveLength(20);
    expect(
      (await neighbor.query(api.tools.listAuthenticatedPage, { ...page(null, 10), scope: "mine" }))
        .page,
    ).toEqual([]);
    const searched = await owner.query(api.tools.listAuthenticatedPage, {
      ...page(null, 10),
      scope: "all",
      search: "Cordless",
    });
    expect(searched.page.map((tool) => tool.name)).toEqual(["Cordless drill"]);
  });

  it("paginates admin loans, revokes access immediately, and backfills legacy reservations", async () => {
    vi.stubEnv("ADMIN_USER_IDS", "admin");
    try {
      const t = convexTest(schema, modules);
      const admin = t.withIdentity({ subject: "admin", tokenIdentifier: "test|admin" });
      const lender = t.withIdentity({ subject: "lender", tokenIdentifier: "test|lender" });
      const borrower = t.withIdentity({ subject: "borrower", tokenIdentifier: "test|borrower" });
      await admin.mutation(api.users.syncCurrent, { name: "Board Admin" });
      const lenderId = await lender.mutation(api.users.syncCurrent, { name: "Tool Lender" });
      const borrowerId = await borrower.mutation(api.users.syncCurrent, { name: "Tool Borrower" });
      const toolId = await t.run((ctx) =>
        ctx.db.insert("tools", {
          ownerId: lenderId,
          name: "Old drill",
          category: "power-tools",
          condition: "good",
          description: "An older shared drill.",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        }),
      );
      const now = Date.now();
      await t.run(async (ctx) => {
        for (let index = 0; index < 23; index++) {
          await ctx.db.insert("loanRequests", {
            toolId,
            lenderId,
            borrowerId,
            startDate: now - 2_000,
            endDate: now + 2_000,
            status: index === 0 ? "approved" : "returned",
            createdAt: now + index,
            updatedAt: now + index,
          });
        }
      });
      expect(
        (await lender.query(api.tools.listAuthenticatedPage, { ...page(null, 10), scope: "all" }))
          .page[0]?.availability,
      ).toBe("reserved");
      await t.mutation(internal.tools.backfillApprovedReservations, {});
      expect((await t.run((ctx) => ctx.db.get(toolId)))?.approvedReservations).toHaveLength(1);
      expect(
        (await lender.query(api.tools.listAuthenticatedPage, { ...page(null, 10), scope: "all" }))
          .page[0],
      ).not.toHaveProperty("approvedReservations");
      const first = await admin.query(api.loans.adminHistory, page(null, 10));
      expect(await admin.query(api.users.listForAdmin, {})).toHaveLength(3);
      expect((await admin.query(api.loans.dashboard, {})).allLoans).toHaveLength(20);
      const second = await admin.query(api.loans.adminHistory, page(first.continueCursor, 10));
      expect(first.page).toHaveLength(10);
      expect(second.page).toHaveLength(10);
      await expect(lender.query(api.loans.adminHistory, page(null, 10))).rejects.toThrow(
        "Administrator access",
      );
      vi.stubEnv("ADMIN_USER_IDS", "");
      await expect(admin.query(api.loans.adminHistory, page(null, 10))).rejects.toThrow(
        "Administrator access",
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
