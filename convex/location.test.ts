import { convexTest } from "convex-test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"]);
const fields = {
  name: "Shared drill",
  category: "power-tools" as const,
  condition: "good" as const,
  description: "A useful cordless drill.",
  location: "North Park",
};
const pickupPin = { latitude: 31.4701, longitude: 74.3042, label: "Community gate" };

afterEach(() => vi.unstubAllEnvs());

describe("private pickup pins", () => {
  it("validates coordinates, persists edits, and never includes coordinates in catalogs", async () => {
    const t = convexTest(schema, modules);
    const owner = t.withIdentity({ subject: "owner", tokenIdentifier: "test|owner" });
    const neighbor = t.withIdentity({ subject: "neighbor", tokenIdentifier: "test|neighbor" });
    await owner.mutation(api.users.syncCurrent, { name: "Tool Owner" });
    await neighbor.mutation(api.users.syncCurrent, { name: "Neighbor" });
    for (const pin of [
      { latitude: 91, longitude: 0 },
      { latitude: 0, longitude: -181 },
      { latitude: Number.NaN, longitude: 0 },
    ]) {
      await expect(
        owner.mutation(api.tools.create, { ...fields, pickupPin: pin }),
      ).rejects.toThrow();
    }
    const toolId = await owner.mutation(api.tools.create, { ...fields, pickupPin });
    expect(await owner.query(api.tools.privateLocation, { toolId })).toEqual(pickupPin);
    await expect(neighbor.query(api.tools.privateLocation, { toolId })).rejects.toThrow();
    await expect(t.query(api.tools.privateLocation, { toolId })).rejects.toThrow();
    const publicPage = await t.query(api.tools.listPublicPage, {
      paginationOpts: { cursor: null, numItems: 10 },
    });
    const privatePage = await neighbor.query(api.tools.listAuthenticatedPage, {
      scope: "all",
      paginationOpts: { cursor: null, numItems: 10 },
    });
    expect(JSON.stringify(publicPage)).not.toContain("31.4701");
    expect(JSON.stringify(privatePage)).not.toContain("31.4701");
    expect(privatePage.page[0]?.location).toBe("North Park");
    await expect(
      neighbor.mutation(api.tools.update, { ...fields, toolId, pickupPin: null }),
    ).rejects.toThrow();
    await owner.mutation(api.tools.update, {
      ...fields,
      toolId,
      pickupPin: { latitude: 30, longitude: 70 },
    });
    expect(await owner.query(api.tools.privateLocation, { toolId })).toEqual({
      latitude: 30,
      longitude: 70,
    });
    await owner.mutation(api.tools.update, { ...fields, toolId, pickupPin: null });
    expect(await owner.query(api.tools.privateLocation, { toolId })).toBeNull();
  });

  it("grants approved borrowers access and revokes it on return", async () => {
    const t = convexTest(schema, modules);
    const owner = t.withIdentity({ subject: "owner", tokenIdentifier: "test|owner" });
    const borrower = t.withIdentity({ subject: "borrower", tokenIdentifier: "test|borrower" });
    await owner.mutation(api.users.syncCurrent, { name: "Tool Owner" });
    await borrower.mutation(api.users.syncCurrent, { name: "Borrower" });
    const toolId = await owner.mutation(api.tools.create, { ...fields, pickupPin });
    const startDate = Date.now() + 86_400_000;
    const loanId = await borrower.mutation(api.loans.request, {
      toolId,
      startDate,
      endDate: startDate + 86_400_000,
    });
    await expect(borrower.query(api.tools.privateLocation, { toolId })).rejects.toThrow();
    await owner.mutation(api.loans.respond, { loanId, decision: "approved" });
    expect(await borrower.query(api.tools.privateLocation, { toolId })).toEqual(pickupPin);
    await borrower.mutation(api.loans.markReturned, { loanId });
    await expect(borrower.query(api.tools.privateLocation, { toolId })).rejects.toThrow();
  });

  it("does not grant an unrelated administrator access to exact pins", async () => {
    vi.stubEnv("ADMIN_USER_IDS", "admin");
    const t = convexTest(schema, modules);
    const owner = t.withIdentity({ subject: "owner", tokenIdentifier: "test|owner" });
    const admin = t.withIdentity({ subject: "admin", tokenIdentifier: "test|admin" });
    await owner.mutation(api.users.syncCurrent, { name: "Tool Owner" });
    await admin.mutation(api.users.syncCurrent, { name: "Board Admin" });
    const toolId = await owner.mutation(api.tools.create, { ...fields, pickupPin });
    await expect(admin.query(api.tools.privateLocation, { toolId })).rejects.toThrow();
  });
});
