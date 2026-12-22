import { convexTest } from "convex-test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"]);

afterEach(() => vi.unstubAllEnvs());

describe("Convex access control", () => {
  it("stores approximate locations, updates them, and reads legacy listings", async () => {
    const t = convexTest(schema, modules);
    const owner = t.withIdentity({ subject: "owner", tokenIdentifier: "test|owner" });
    const ownerId = await owner.mutation(api.users.syncCurrent, { name: "Tool Owner" });
    await expect(
      owner.mutation(api.tools.create, {
        name: "Cordless drill",
        category: "power-tools",
        condition: "good",
        description: "Includes two batteries.",
        location: " ",
      }),
    ).rejects.toThrow();
    const toolId = await owner.mutation(api.tools.create, {
      name: "Cordless drill",
      category: "power-tools",
      condition: "good",
      description: "Includes two batteries.",
      location: "  North Park  ",
    });
    expect(
      (
        await owner.query(api.tools.listAuthenticatedPage, {
          scope: "all",
          paginationOpts: { cursor: null, numItems: 100 },
        })
      ).page.find((tool) => tool._id === toolId)?.location,
    ).toBe("North Park");
    await owner.mutation(api.tools.update, {
      toolId,
      name: "Cordless drill",
      category: "power-tools",
      condition: "good",
      description: "Includes two batteries.",
      location: "Riverside",
    });
    expect(
      (
        await owner.query(api.tools.listAuthenticatedPage, {
          scope: "all",
          paginationOpts: { cursor: null, numItems: 100 },
        })
      ).page.find((tool) => tool._id === toolId)?.location,
    ).toBe("Riverside");
    const legacyId = await t.run((ctx) =>
      ctx.db.insert("tools", {
        ownerId,
        name: "Old spade",
        category: "garden",
        condition: "fair",
        description: "A sturdy garden spade.",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }),
    );
    expect(
      (
        await owner.query(api.tools.listAuthenticatedPage, {
          scope: "all",
          paginationOpts: { cursor: null, numItems: 100 },
        })
      ).page.find((tool) => tool._id === legacyId)?.location,
    ).toBeUndefined();
    expect(await owner.query(api.tools.privateLocation, { toolId: legacyId })).toBeNull();
  });
  it("keeps owner data out of the public catalog", async () => {
    const t = convexTest(schema, modules);
    const alice = t.withIdentity({ subject: "alice", tokenIdentifier: "test|alice" });
    await alice.mutation(api.users.syncCurrent, {
      name: "Alice Neighbor",
      email: "alice@example.com",
    });
    await alice.mutation(api.tools.create, {
      name: "Cordless drill",
      category: "power-tools",
      condition: "good",
      description: "Includes two charged batteries.",
      location: "North Park",
    });

    const tools = await t.query(api.tools.listPublicPage, {
      paginationOpts: { cursor: null, numItems: 100 },
    });
    expect(tools.page).toHaveLength(1);
    expect(tools.page[0]).toEqual(
      expect.objectContaining({ name: "Cordless drill", category: "power-tools" }),
    );
    expect(tools.page[0]).not.toHaveProperty("ownerId");
    expect(tools.page[0]).not.toHaveProperty("description");
  });

  it("blocks another user but permits an admin to remove a listing", async () => {
    vi.stubEnv("ADMIN_USER_IDS", "admin-subject");
    const t = convexTest(schema, modules);
    const owner = t.withIdentity({ subject: "owner-subject", tokenIdentifier: "test|owner" });
    const neighbor = t.withIdentity({
      subject: "neighbor-subject",
      tokenIdentifier: "test|neighbor",
    });
    const admin = t.withIdentity({ subject: "admin-subject", tokenIdentifier: "test|admin" });

    await owner.mutation(api.users.syncCurrent, { name: "Tool Owner" });
    await neighbor.mutation(api.users.syncCurrent, { name: "Other Neighbor" });
    await admin.mutation(api.users.syncCurrent, { name: "Board Admin" });
    const toolId = await owner.mutation(api.tools.create, {
      name: "Garden spade",
      category: "garden",
      condition: "fair",
      description: "A sturdy full-size garden spade.",
      location: "Old Town",
    });

    await expect(neighbor.mutation(api.tools.remove, { toolId })).rejects.toThrow(
      "You can only manage your own listings",
    );
    await expect(admin.mutation(api.tools.remove, { toolId })).resolves.toBeNull();
    await expect(
      t.query(api.tools.listPublicPage, { paginationOpts: { cursor: null, numItems: 100 } }),
    ).resolves.toMatchObject({ page: [] });
  });

  it("revokes admin access immediately when the server allowlist changes", async () => {
    vi.stubEnv("ADMIN_USER_IDS", "admin-subject,super-subject");
    const t = convexTest(schema, modules);
    const admin = t.withIdentity({ subject: "admin-subject", tokenIdentifier: "test|admin" });
    const superAdmin = t.withIdentity({ subject: "super-subject", tokenIdentifier: "test|super" });
    const owner = t.withIdentity({ subject: "owner-subject", tokenIdentifier: "test|owner" });
    await admin.mutation(api.users.syncCurrent, { name: "Board Admin" });
    await superAdmin.mutation(api.users.syncCurrent, { name: "Second Admin" });
    await owner.mutation(api.users.syncCurrent, { name: "Tool Owner" });
    const toolId = await owner.mutation(api.tools.create, {
      name: "Garden spade",
      category: "garden",
      condition: "good",
      description: "A sturdy full-size garden spade.",
      location: "Old Town",
    });
    expect((await admin.query(api.users.current, {}))?.role).toBe("admin");
    vi.stubEnv("ADMIN_USER_IDS", "super-subject");
    expect((await admin.query(api.users.current, {}))?.role).toBe("user");
    expect(
      (
        await superAdmin.query(api.users.listForAdminPage, {
          paginationOpts: { cursor: null, numItems: 100 },
        })
      ).page.find((user) => user.clerkUserId === "admin-subject")?.role,
    ).toBe("user");
    await expect(
      admin.query(api.users.listForAdminPage, { paginationOpts: { cursor: null, numItems: 100 } }),
    ).rejects.toThrow("Administrator access");
    await expect(admin.mutation(api.tools.remove, { toolId })).rejects.toThrow(
      "You can only manage your own listings",
    );
  });

  it("limits decisions to the lender and rejects overlapping approvals", async () => {
    const t = convexTest(schema, modules);
    const owner = t.withIdentity({ subject: "owner", tokenIdentifier: "test|owner" });
    const firstBorrower = t.withIdentity({ subject: "first", tokenIdentifier: "test|first" });
    const secondBorrower = t.withIdentity({ subject: "second", tokenIdentifier: "test|second" });
    await owner.mutation(api.users.syncCurrent, { name: "Tool Owner" });
    await firstBorrower.mutation(api.users.syncCurrent, { name: "First Borrower" });
    await secondBorrower.mutation(api.users.syncCurrent, { name: "Second Borrower" });
    const toolId = await owner.mutation(api.tools.create, {
      name: "Camp stove",
      category: "camping",
      condition: "good",
      description: "Compact two-burner propane camp stove.",
      location: "Riverside",
    });
    const startDate = Date.now() + 2 * 86_400_000;
    const endDate = startDate + 3 * 86_400_000;
    const firstLoan = await firstBorrower.mutation(api.loans.request, {
      toolId,
      startDate,
      endDate,
    });
    const secondLoan = await secondBorrower.mutation(api.loans.request, {
      toolId,
      startDate: startDate + 86_400_000,
      endDate: endDate + 86_400_000,
    });
    const laterStart = endDate + 2 * 86_400_000;
    const laterLoan = await secondBorrower.mutation(api.loans.request, {
      toolId,
      startDate: laterStart,
      endDate: laterStart + 86_400_000,
    });

    await expect(
      firstBorrower.mutation(api.loans.respond, { loanId: firstLoan, decision: "approved" }),
    ).rejects.toThrow("Only the lender can approve or decline");
    await owner.mutation(api.loans.respond, { loanId: firstLoan, decision: "approved" });
    await expect(
      owner.mutation(api.loans.respond, { loanId: secondLoan, decision: "approved" }),
    ).rejects.toThrow("already reserved");
    expect(
      (
        await owner.query(api.tools.listAuthenticatedPage, {
          scope: "all",
          paginationOpts: { cursor: null, numItems: 100 },
        })
      ).page.find((tool) => tool._id === toolId)?.availability,
    ).toBe("available");
    expect(
      (
        await t.query(api.tools.listPublicPage, {
          paginationOpts: { cursor: null, numItems: 100 },
        })
      ).page.map((tool) => tool._id),
    ).toContain(toolId);
    vi.useFakeTimers();
    try {
      vi.setSystemTime(startDate + 1_000);
      expect(
        (
          await owner.query(api.tools.listAuthenticatedPage, {
            scope: "all",
            paginationOpts: { cursor: null, numItems: 100 },
          })
        ).page.find((tool) => tool._id === toolId)?.availability,
      ).toBe("reserved");
      expect(
        (
          await t.query(api.tools.listPublicPage, {
            paginationOpts: { cursor: null, numItems: 100 },
          })
        ).page,
      ).toEqual([]);
      vi.setSystemTime(endDate + 1_000);
      expect(
        (
          await owner.query(api.tools.listAuthenticatedPage, {
            scope: "all",
            paginationOpts: { cursor: null, numItems: 100 },
          })
        ).page.find((tool) => tool._id === toolId)?.availability,
      ).toBe("overdue");
      expect(
        (
          await t.query(api.tools.listPublicPage, {
            paginationOpts: { cursor: null, numItems: 100 },
          })
        ).page,
      ).toEqual([]);
      expect((await firstBorrower.query(api.loans.dashboard, {})).myRequests[0]?.isOverdue).toBe(
        true,
      );
      await expect(
        secondBorrower.mutation(api.loans.request, {
          toolId,
          startDate: laterStart + 2 * 86_400_000,
          endDate: laterStart + 3 * 86_400_000,
        }),
      ).rejects.toThrow("overdue loan");
      await expect(
        owner.mutation(api.loans.respond, { loanId: laterLoan, decision: "approved" }),
      ).rejects.toThrow("Return the overdue loan");
      await expect(
        owner.mutation(api.loans.respond, { loanId: secondLoan, decision: "approved" }),
      ).rejects.toThrow("Return the overdue loan");
      await firstBorrower.mutation(api.loans.markReturned, { loanId: firstLoan });
      expect(
        (
          await owner.query(api.tools.listAuthenticatedPage, {
            scope: "all",
            paginationOpts: { cursor: null, numItems: 100 },
          })
        ).page.find((tool) => tool._id === toolId)?.availability,
      ).toBe("available");
      expect(
        (
          await t.query(api.tools.listPublicPage, {
            paginationOpts: { cursor: null, numItems: 100 },
          })
        ).page.map((tool) => tool._id),
      ).toContain(toolId);
      expect((await firstBorrower.query(api.loans.dashboard, {})).myRequests[0]?.isOverdue).toBe(
        false,
      );
      await owner.mutation(api.loans.respond, { loanId: laterLoan, decision: "approved" });
      expect(
        (
          await owner.query(api.tools.listAuthenticatedPage, {
            scope: "all",
            paginationOpts: { cursor: null, numItems: 100 },
          })
        ).page.find((tool) => tool._id === toolId)?.availability,
      ).toBe("available");
      vi.setSystemTime(laterStart + 1_000);
      expect(
        (
          await owner.query(api.tools.listAuthenticatedPage, {
            scope: "all",
            paginationOpts: { cursor: null, numItems: 100 },
          })
        ).page.find((tool) => tool._id === toolId)?.availability,
      ).toBe("reserved");
    } finally {
      vi.useRealTimers();
    }
  });
});
