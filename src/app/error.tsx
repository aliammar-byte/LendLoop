"use client";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section className="section-shell page-state" role="alert">
      <h1>We couldn&apos;t load this page.</h1>
      <p className="state-message">Please try again. If the issue continues, contact support.</p>
      <button className="button button-primary" type="button" onClick={reset}>
        Try again
      </button>
    </section>
  );
}
