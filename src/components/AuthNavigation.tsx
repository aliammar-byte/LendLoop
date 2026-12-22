"use client";

import { UserButton, useUser } from "@clerk/nextjs";
import { useHydrated } from "@/lib/useHydrated";
import Link from "next/link";

export function AuthNavigation() {
  const { isLoaded, isSignedIn } = useUser();
  const mounted = useHydrated();

  if (!mounted || !isLoaded) {
    return (
      <span aria-hidden="true" className="button button-secondary" style={{ visibility: "hidden" }}>
        Dashboard
      </span>
    );
  }

  if (isSignedIn) {
    return (
      <>
        <Link className="button button-secondary" href="/dashboard">
          Dashboard
        </Link>
        <UserButton />
      </>
    );
  }

  return (
    <Link className="button button-secondary" href="/sign-in">
      Sign In
    </Link>
  );
}
