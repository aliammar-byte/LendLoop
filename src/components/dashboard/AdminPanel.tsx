"use client";

import { useMutation, usePaginatedQuery } from "convex/react";
import { useState, useTransition } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { formatDate } from "@/lib/labels";
import type { Loan } from "./types";

interface AdminUser {
  _id: Id<"users">;
  name: string;
  email?: string;
  role: "admin" | "user";
  trustedLender: boolean;
}

export function AdminPanel() {
  const userPage = usePaginatedQuery(api.users.listForAdminPage, {}, { initialNumItems: 20 });
  const loanPage = usePaginatedQuery(api.loans.adminHistory, {}, { initialNumItems: 20 });
  const users = userPage.results as AdminUser[];
  const allLoans = loanPage.results as Loan[];
  const setTrusted = useMutation(api.users.setTrustedLender);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");

  function toggle(user: AdminUser) {
    setMessage("");
    startTransition(async () => {
      try {
        await setTrusted({ userId: user._id, trusted: !user.trustedLender });
      } catch {
        setMessage("Could not update this lender. Try again.");
      }
    });
  }

  return (
    <section className="admin-panel" aria-labelledby="admin-heading">
      <div className="content-heading">
        <div>
          <p className="eyebrow">Administration</p>
          <h2 id="admin-heading">Community Oversight</h2>
        </div>
      </div>
      <h3>Trusted Lenders</h3>
      {userPage.status === "LoadingFirstPage" ? (
        <div className="skeleton-list" role="status" aria-label="Loading neighbors">
          <span className="skeleton-card" />
        </div>
      ) : null}
      {userPage.status === "Exhausted" && users.length === 0 ? (
        <p className="state-message">No neighbors have joined yet.</p>
      ) : null}
      <ul className="admin-user-list">
        {users?.map((user) => (
          <li key={user._id}>
            <span>
              <strong>{user.name}</strong>
              <small>{user.email ?? "No email shared"}</small>
            </span>
            <button
              className="button button-secondary button-small"
              type="button"
              onClick={() => toggle(user)}
              disabled={pending || user.role === "admin"}
            >
              {user.trustedLender ? "Remove Trust" : "Mark Trusted"}
            </button>
          </li>
        ))}
      </ul>
      {userPage.status !== "Exhausted" ? (
        <button
          className="button button-secondary"
          type="button"
          disabled={userPage.status !== "CanLoadMore"}
          onClick={() => userPage.loadMore(20)}
        >
          {userPage.status === "LoadingMore" ? "Loading…" : "Load more neighbors"}
        </button>
      ) : null}
      <p className="form-error" aria-live="polite">
        {message}
      </p>
      <h3>All Loans</h3>
      {loanPage.status === "LoadingFirstPage" ? (
        <p className="state-message">Loading loan history…</p>
      ) : null}
      {loanPage.status === "Exhausted" && allLoans.length === 0 ? (
        <p className="state-message">No loans recorded yet.</p>
      ) : null}
      {allLoans.length ? (
        <div className="table-scroll" tabIndex={0} role="region" aria-label="All loans table">
          <table>
            <thead>
              <tr>
                <th>Tool</th>
                <th>Borrower</th>
                <th>Lender</th>
                <th>Dates</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {allLoans.map((loan) => (
                <tr key={loan._id}>
                  <td>{loan.toolName}</td>
                  <td>{loan.borrowerName}</td>
                  <td>{loan.lenderName}</td>
                  <td>
                    {formatDate(loan.startDate)} – {formatDate(loan.endDate)}
                  </td>
                  <td>
                    <span className={`status status-${loan.status}`}>{loan.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {loanPage.status !== "Exhausted" ? (
        <button
          className="button button-secondary"
          type="button"
          disabled={loanPage.status !== "CanLoadMore"}
          onClick={() => loanPage.loadMore(20)}
        >
          {loanPage.status === "LoadingMore" ? "Loading…" : "Load more loans"}
        </button>
      ) : null}
    </section>
  );
}
