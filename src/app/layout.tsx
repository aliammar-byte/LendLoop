import { ClerkProvider, Show, SignInButton, UserButton } from "@clerk/nextjs";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ConvexClientProvider } from "./ConvexClientProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "LendLoop", template: "%s · LendLoop" },
  description: "Borrow what you need. Lend what you don’t.",
};

export const viewport: Viewport = { themeColor: "#f6f3ea", colorScheme: "light" };

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <ClerkProvider>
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
                <Suspense>
                  <Show when="signed-out">
                    <SignInButton mode="modal">
                      <button className="button button-secondary" type="button">
                        Sign In
                      </button>
                    </SignInButton>
                  </Show>
                  <Show when="signed-in">
                    <Link className="button button-secondary" href="/dashboard">
                      Dashboard
                    </Link>
                    <UserButton />
                  </Show>
                </Suspense>
              </nav>
            </header>
            <main id="main-content">{children}</main>
            <footer className="site-footer">
              <span translate="no">LendLoop</span> · Built for useful neighborhoods.
            </footer>
          </ConvexClientProvider>
        </body>
      </html>
    </ClerkProvider>
  );
}
