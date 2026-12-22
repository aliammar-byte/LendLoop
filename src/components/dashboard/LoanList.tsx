"use client";

import { useMutation } from "convex/react";
import { useState, useTransition } from "react";
import { api } from "../../../convex/_generated/api";
import { formatDate, formatRelativeDate } from "@/lib/labels";
import { mutationErrorMessage } from "@/lib/mutationError";
import type { CurrentUser, Loan } from "./types";
import { PickupLocation } from "./PickupLocation";

export function LoanList({
  current,
  loans,
  kind,
}: {
  current: CurrentUser;
  loans: Loan[] | undefined;
  kind: "mine" | "incoming";
}) {
  return (
    <section className="dashboard-content" aria-labelledby="loan-list-heading">
      <div className="content-heading">
        <div>
          <p className="eyebrow">{kind === "mine" ? "Borrowing" : "Your Tools"}</p>
          <h2 id="loan-list-heading">{kind === "mine" ? "My Requests" : "Incoming Requests"}</h2>
        </div>
      </div>
      {loans === undefined ? (
        <div className="skeleton-list" role="status" aria-label="Loading requests">
          <span className="skeleton-card" />
          <span className="skeleton-card" />
        </div>
      ) : null}
      {loans?.length === 0 ? (
        <p className="state-message">
          {kind === "mine"
            ? "No requests yet. Browse the board to find something useful."
            : "No incoming requests yet. New requests will appear here."}
        </p>
      ) : null}
      <ul className="loan-list" aria-live="polite">
        {loans?.map((loan) => (
          <LoanCard current={current} key={loan._id} loan={loan} kind={kind} />
        ))}
      </ul>
    </section>
  );
}

function LoanCard({
  current,
  loan,
  kind,
}: {
  current: CurrentUser;
  loan: Loan;
  kind: "mine" | "incoming";
}) {
  const respond = useMutation(api.loans.respond);
  const markReturned = useMutation(api.loans.markReturned);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function run(action: "approved" | "declined" | "returned") {
    setError("");
    startTransition(async () => {
      try {
        if (action === "returned") await markReturned({ loanId: loan._id });
        else await respond({ loanId: loan._id, decision: action });
      } catch (caught) {
        setError(mutationErrorMessage(caught, "The request could not be updated. Try again."));
      }
    });
  }

  const latestActivity = loan.activity[0];
  return (
    <li className="loan-card">
      <div className="loan-main">
        <div>
          <span className={`status status-${loan.isOverdue ? "overdue" : loan.status}`}>
            {loan.isOverdue ? "overdue" : loan.status}
          </span>
          <h3>{loan.toolName}</h3>
          <p>
            {formatDate(loan.startDate)} – {formatDate(loan.endDate)}
          </p>
          <p>{kind === "mine" ? `Lender: ${loan.lenderName}` : `Borrower: ${loan.borrowerName}`}</p>
        </div>
        <div className="loan-actions">
          {kind === "incoming" && loan.status === "pending" ? (
            <>
              <button
                className="button button-primary button-small"
                type="button"
                onClick={() => run("approved")}
                disabled={pending}
              >
                Approve
              </button>
              <button
                className="button button-secondary button-small"
                type="button"
                onClick={() => run("declined")}
                disabled={pending}
              >
                Decline
              </button>
            </>
          ) : null}
          {loan.status === "approved" &&
          (loan.borrowerId === current._id || loan.lenderId === current._id) ? (
            <button
              className="button button-secondary button-small"
              type="button"
              onClick={() => run("returned")}
              disabled={pending}
            >
              Mark Returned
            </button>
          ) : null}
        </div>
      </div>
      {latestActivity ? (
        <p className={`activity-line activity-${latestActivity.status}`}>
          Automation: {latestActivity.detail} · {formatRelativeDate(latestActivity.occurredAt)}
        </p>
      ) : null}
      {loan.status === "approved" ? <PickupLocation toolId={loan.toolId} /> : null}
      <p className="form-error" aria-live="polite">
        {error}
      </p>
    </li>
  );
}
