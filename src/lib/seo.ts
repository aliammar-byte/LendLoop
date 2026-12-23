import type { Metadata } from "next";

export const siteUrl = new URL("https://lendloop-community.vercel.app");

export function publicMetadata(
  path: "/" | "/privacy" | "/terms",
  title: string,
  description: string,
): Metadata {
  const url = new URL(path, siteUrl).toString();
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      locale: "en_US",
      siteName: "LendLoop",
      title,
      description,
      url,
    },
    twitter: { card: "summary_large_image", title, description },
  };
}
