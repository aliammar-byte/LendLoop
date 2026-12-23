import { SignUp } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Sign Up",
  robots: { index: false, follow: false, noarchive: true },
};

export default function SignUpPage() {
  return (
    <section className="auth-page section-shell" aria-labelledby="sign-up-title">
      <div className="auth-intro">
        <p className="eyebrow">Join your neighborhood</p>
        <h1 id="sign-up-title">Create your LendLoop account</h1>
        <p>Find useful tools nearby and share the ones you own.</p>
      </div>
      <Suspense fallback={<p className="state-message">Loading sign-up…</p>}>
        <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" />
      </Suspense>
    </section>
  );
}
