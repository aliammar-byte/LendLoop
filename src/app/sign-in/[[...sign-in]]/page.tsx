import { SignIn } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Sign In",
  robots: { index: false, follow: false, noarchive: true },
};

export default function SignInPage() {
  return (
    <section className="auth-page section-shell" aria-labelledby="sign-in-title">
      <div className="auth-intro">
        <p className="eyebrow">Welcome back</p>
        <h1 id="sign-in-title">Sign in to LendLoop</h1>
        <p>Share what you have and borrow what you need in your neighborhood.</p>
      </div>
      <Suspense fallback={<p className="state-message">Loading sign-in…</p>}>
        <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" />
      </Suspense>
    </section>
  );
}
