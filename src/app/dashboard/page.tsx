import type { Metadata } from "next";
import { Suspense } from "react";
import { Dashboard } from "@/components/dashboard/Dashboard";

export const metadata: Metadata = {
  title: "Neighborhood Board",
  robots: { index: false, follow: false, noarchive: true },
};

export default function DashboardPage() {
  return (
    <Suspense fallback={<p className="state-message page-state">Loading your neighborhood…</p>}>
      <Dashboard />
    </Suspense>
  );
}
