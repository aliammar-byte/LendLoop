import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AuthNavigation } from "@/components/AuthNavigation";
import { ConvexClientProvider } from "./ConvexClientProvider";
import { siteUrl } from "@/lib/seo";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: { default: "LendLoop", template: "%s · LendLoop" },
  description: "Borrow what you need. Lend what you don’t.",
  verification: process.env.GOOGLE_SITE_VERIFICATION
    ? { google: process.env.GOOGLE_SITE_VERIFICATION }
    : undefined,
};

export const viewport: Viewport = { themeColor: "#f6f3ea", colorScheme: "light" };

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <ClerkProvider
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/dashboard"
      signUpFallbackRedirectUrl="/dashboard"
      appearance={{
        variables: {
          colorPrimary: "#1f6b4f",
        },
      }}
    >
      <html lang="en">
        <body>
          <a className="skip-link" href="#main-content">
            Skip to Main Content
          </a>
          <ConvexClientProvider>
            <header className="site-header">
              <Link className="brand" href="/" translate="no">
                <span className="brand-mark" aria-hidden="true">
                  L
                </span>
                LendLoop
              </Link>
              <nav className="header-actions" aria-label="Account navigation">
                <Link className="header-link" href="/#how-heading">
                  How it works
                </Link>
                <Link className="header-link" href="/#available-tools-heading">
                  Browse tools
                </Link>
                <AuthNavigation />
              </nav>
            </header>
            <main id="main-content">{children}</main>
            <footer className="site-footer">
              <span>
                <span translate="no">LendLoop</span> · Built for useful neighborhoods.
              </span>
              <nav className="footer-links" aria-label="Legal information">
                <Link href="/privacy">Privacy Policy</Link>
                <Link href="/terms">Terms of Service</Link>
              </nav>
            </footer>
          </ConvexClientProvider>
        </body>
      </html>
    </ClerkProvider>
  );
}
