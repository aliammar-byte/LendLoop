"use client";

import { useUser } from "@clerk/nextjs";
import { useHydrated } from "@/lib/useHydrated";
import Link from "next/link";

export function HeroAuthCta() {
  const { isLoaded, isSignedIn } = useUser();
  const mounted = useHydrated();

  if (!mounted || !isLoaded) {
    return (
      <span
        aria-hidden="true"
        className="button button-primary button-large"
        style={{ visibility: "hidden" }}
      >
        Start Lending or Borrowing
      </span>
    );
  }

  if (isSignedIn) {
    return (
      <Link className="button button-primary button-large" href="/dashboard">
        Start Lending or Borrowing
      </Link>
    );
  }

  return (
    <Link className="button button-primary button-large" href="/sign-in">
      Sign In to Lend or Borrow
    </Link>
  );
}
