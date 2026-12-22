import { describe, expect, it } from "vitest";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { config } from "./proxy";

describe("Clerk proxy route coverage", () => {
  it.each([
    "/__clerk",
    "/__clerk/v1/client",
    "/dashboard",
    "/dashboard?view=requests",
    "/sign-in",
    "/sign-in/sso-callback",
    "/sign-up",
    "/sign-up/sso-callback",
    "/api/health",
  ])("runs on %s", (path) => {
    expect(
      unstable_doesMiddlewareMatch({
        config,
        nextConfig: {},
        url: `https://lendloop-community.vercel.app${path}`,
      }),
    ).toBe(true);
  });

  it("skips Next.js static assets", () => {
    expect(
      unstable_doesMiddlewareMatch({
        config,
        nextConfig: {},
        url: "https://lendloop-community.vercel.app/_next/static/app.js",
      }),
    ).toBe(false);
  });
});
