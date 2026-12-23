import { describe, expect, it } from "vitest";
import sitemap from "../app/sitemap";
import robots from "../app/robots";
import { publicMetadata, siteUrl } from "./seo";

describe("public search metadata", () => {
  it("uses distinct absolute canonicals for indexable pages", () => {
    const pages = [
      publicMetadata("/", "Home | LendLoop", "Home description"),
      publicMetadata("/privacy", "Privacy | LendLoop", "Privacy description"),
      publicMetadata("/terms", "Terms | LendLoop", "Terms description"),
    ];
    expect(pages.map((page) => page.alternates?.canonical)).toEqual([
      siteUrl.toString(),
      `${siteUrl}privacy`,
      `${siteUrl}terms`,
    ]);
    expect(new Set(pages.map((page) => page.openGraph?.title)).size).toBe(3);
  });

  it("lists only public pages and keeps noindex routes crawlable", () => {
    expect(sitemap().map((item) => item.url)).toEqual([
      siteUrl.toString(),
      `${siteUrl}privacy`,
      `${siteUrl}terms`,
    ]);
    expect(robots().rules).toEqual({
      userAgent: "*",
      allow: "/",
      disallow: ["/api", "/__clerk"],
    });
  });
});
