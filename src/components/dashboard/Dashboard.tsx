"use client";

import { useUser } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import { AdminPanel } from "./AdminPanel";
import { LoanList } from "./LoanList";
import { ToolBoard } from "./ToolBoard";
import type { CurrentUser, DashboardLoans, Tool } from "./types";

const TABS = ["tools", "listings", "requests", "incoming"] as const;

export function Dashboard() {
  const { user: clerkUser, isLoaded } = useUser();
  const current = useQuery(api.users.current) as CurrentUser | null | undefined;
  const syncCurrent = useMutation(api.users.syncCurrent);
  const synced = useRef(false);
  const [syncError, setSyncError] = useState("");

  useEffect(() => {
    if (!isLoaded || !clerkUser || current !== null || synced.current) return;
    synced.current = true;
    setSyncError("");
    void syncCurrent({
      name: clerkUser.fullName ?? clerkUser.firstName ?? "Neighbor",
      email: clerkUser.primaryEmailAddress?.emailAddress,
    }).catch(() => {
      synced.current = false;
      setSyncError("Account setup failed. Refresh the page to try again.");
    });
  }, [clerkUser, current, isLoaded, syncCurrent]);

  if (!isLoaded || current === undefined || current === null) {
    return (
      <p className="state-message page-state" aria-live="polite">
        {syncError || "Preparing your neighborhood board…"}
      </p>
    );
  }
  return <DashboardReady current={current} />;
}

function DashboardReady({ current }: { current: CurrentUser }) {
  const params = useSearchParams();
  const rawTab = params.get("view") ?? "tools";
  const tab = TABS.includes(rawTab as (typeof TABS)[number]) ? rawTab : "tools";
  const tools = useQuery(api.tools.listAuthenticated) as Tool[] | undefined;
  const loans = useQuery(api.loans.dashboard) as DashboardLoans | undefined;

  return (
    <div className="dashboard-shell">
      <section className="dashboard-intro">
        <div>
          <p className="eyebrow">Neighborhood Board</p>
          <h1>Welcome Back, {current.name.split(" ")[0]}</h1>
          <p>Share what you have and borrow what you need.</p>
        </div>
        <span className={`role-badge ${current.role === "admin" ? "role-admin" : ""}`}>
          {current.role === "admin" ? "Administrator" : "Neighbor"}
        </span>
      </section>

      <nav className="dashboard-tabs" aria-label="Dashboard views">
        <TabLink active={tab === "tools"} href="/dashboard?view=tools" label="All Tools" />
        <TabLink active={tab === "listings"} href="/dashboard?view=listings" label="My Listings" />
        <TabLink active={tab === "requests"} href="/dashboard?view=requests" label="My Requests" />
        <TabLink active={tab === "incoming"} href="/dashboard?view=incoming" label="Incoming" />
      </nav>

      {tab === "tools" ? <ToolBoard current={current} tools={tools} mode="all" /> : null}
      {tab === "listings" ? <ToolBoard current={current} tools={tools} mode="mine" /> : null}
      {tab === "requests" ? (
        <LoanList current={current} loans={loans?.myRequests} kind="mine" />
      ) : null}
      {tab === "incoming" ? (
        <LoanList current={current} loans={loans?.incoming} kind="incoming" />
      ) : null}
      {current.role === "admin" ? <AdminPanel allLoans={loans?.allLoans} /> : null}
    </div>
  );
}

function TabLink({ href, label, active }: { href: string; label: string; active: boolean }) {
  return (
    <Link
      className={active ? "tab-link tab-link-active" : "tab-link"}
      href={href}
      aria-current={active ? "page" : undefined}
    >
      {label}
    </Link>
  );
}
