"use client";

import { useMutation, useQuery } from "convex/react";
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

export function AdminPanel({ allLoans }: { allLoans: Loan[] | undefined }) {
  const users = useQuery(api.users.listForAdmin) as AdminUser[] | undefined;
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
      {users === undefined ? (
        <div className="skeleton-list" aria-label="Loading neighbors">
          <span className="skeleton-card" />
        </div>
      ) : null}
      {users?.length === 0 ? <p className="state-message">No neighbors have joined yet.</p> : null}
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
      <p className="form-error" aria-live="polite">
        {message}
      </p>
      <h3>All Loans</h3>
      {allLoans === undefined ? <p className="state-message">Loading loan history…</p> : null}
      {allLoans?.length === 0 ? <p className="state-message">No loans recorded yet.</p> : null}
      {allLoans?.length ? (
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
              {allLoans?.map((loan) => (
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
    </section>
  );
}
