import type { ReactNode } from "react";

export function LegalPage({
  eyebrow,
  title,
  intro,
  children,
}: {
  eyebrow: string;
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <article className="legal-page section-shell" aria-labelledby="legal-title">
      <header className="legal-header">
        <p className="eyebrow">{eyebrow}</p>
        <h1 id="legal-title">{title}</h1>
        <p className="legal-intro">{intro}</p>
        <p className="legal-updated">Last updated December 23, 2026</p>
      </header>
      <div className="legal-content">{children}</div>
    </article>
  );
}
