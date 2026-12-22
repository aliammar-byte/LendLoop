"use client";

import { useMutation, usePaginatedQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { mutationErrorMessage } from "@/lib/mutationError";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { categoryLabel, conditionLabel } from "@/lib/labels";
import type { CurrentUser, Tool } from "./types";

const CATEGORIES = [
  "all",
  "power-tools",
  "garden",
  "kitchen",
  "camping",
  "hand-tools",
  "other",
] as const;
type ToolCategory = Exclude<(typeof CATEGORIES)[number], "all">;
type ToolCondition = "like-new" | "good" | "fair";

export function ToolBoard({ current, mode }: { current: CurrentUser; mode: "all" | "mine" }) {
  const params = useSearchParams();
  const requestedCategory = params.get("category") ?? "all";
  const selectedCategory = CATEGORIES.includes(requestedCategory as (typeof CATEGORIES)[number])
    ? requestedCategory
    : "all";
  const [editing, setEditing] = useState<Tool | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sort, setSort] = useState("newest");
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);
  const {
    results: tools,
    status,
    loadMore,
  } = usePaginatedQuery(
    api.tools.listAuthenticatedPage,
    {
      scope: mode,
      category: selectedCategory === "all" ? undefined : (selectedCategory as ToolCategory),
      search: debouncedSearch || undefined,
    },
    { initialNumItems: 12 },
  );
  function closeForm() {
    setFormOpen(false);
    setEditing(null);
  }
  const shownTools = ([...tools] as Tool[]).sort((left, right) => {
    if (sort === "name") return left.name.localeCompare(right.name);
    if (sort === "category")
      return left.category.localeCompare(right.category) || left.name.localeCompare(right.name);
    if (sort === "availability")
      return (
        left.availability.localeCompare(right.availability) || left.name.localeCompare(right.name)
      );
    return right._creationTime - left._creationTime;
  });

  return (
    <section className="dashboard-content" aria-labelledby="tool-board-heading">
      <div className="content-heading">
        <div>
          <p className="eyebrow">{mode === "mine" ? "Your Shared Gear" : "Browse the Board"}</p>
          <h2 id="tool-board-heading">{mode === "mine" ? "My Listings" : "All Tools"}</h2>
        </div>
        {notice ? (
          <div className="toast-notice" role="status">
            <span>{notice}</span>
            <button type="button" aria-label="Dismiss notification" onClick={() => setNotice("")}>
              ×
            </button>
          </div>
        ) : null}
        <details
          className="form-disclosure"
          open={formOpen}
          onToggle={(event) => setFormOpen(event.currentTarget.open)}
        >
          <summary className="button button-primary">
            {editing ? "Edit Listing" : "List a Tool"}
          </summary>
          <ToolForm
            key={editing?._id ?? "new"}
            tool={editing}
            onCancel={closeForm}
            onDone={() => {
              setNotice(editing ? "Listing updated." : "Tool published successfully.");
              closeForm();
            }}
          />
        </details>
      </div>

      <div className="catalog-controls">
        <label className="search-field">
          <span className="visually-hidden">Search tools</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search tool names"
          />
        </label>
        <label className="sort-field">
          <span>Sort loaded tools by</span>
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="newest">Newest</option>
            <option value="name">Name</option>
            <option value="category">Category</option>
            <option value="availability">Availability</option>
          </select>
        </label>
      </div>

      <div className="filter-row" aria-label="Filter tools by category">
        {CATEGORIES.map((category) => {
          const next = new URLSearchParams(params.toString());
          if (category === "all") next.delete("category");
          else next.set("category", category);
          return (
            <Link
              className={
                selectedCategory === category ? "filter-chip filter-chip-active" : "filter-chip"
              }
              href={`/dashboard?${next.toString()}`}
              key={category}
              aria-current={selectedCategory === category ? "true" : undefined}
            >
              {category === "all" ? "All" : categoryLabel(category)}
            </Link>
          );
        })}
      </div>

      {search.trim() !== debouncedSearch ? (
        <p className="state-message" role="status">
          Updating search…
        </p>
      ) : null}

      {status === "LoadingFirstPage" ? (
        <div className="skeleton-grid" role="status" aria-label="Loading tools">
          <span className="skeleton-card" />
          <span className="skeleton-card" />
          <span className="skeleton-card" />
        </div>
      ) : null}
      {status !== "LoadingFirstPage" && shownTools.length === 0 ? (
        <p className="state-message">
          {search
            ? "No tools match your search. Try another term."
            : mode === "mine"
              ? "You haven’t listed a tool yet. Share one to get started."
              : "No tools match this category. Try another filter."}
        </p>
      ) : null}
      <ul className="tool-grid dashboard-tool-grid" aria-live="polite">
        {shownTools.map((tool) => (
          <ToolCard
            current={current}
            key={tool._id}
            tool={tool}
            onEdit={() => {
              setNotice("");
              setEditing(tool);
              setFormOpen(true);
            }}
          />
        ))}
      </ul>
      {status !== "Exhausted" ? (
        <button
          className="button button-secondary"
          type="button"
          disabled={status !== "CanLoadMore"}
          onClick={() => loadMore(12)}
        >
          {status === "LoadingMore" ? "Loading…" : "Load more tools"}
        </button>
      ) : null}
    </section>
  );
}

function ToolCard({
  current,
  tool,
  onEdit,
}: {
  current: CurrentUser;
  tool: Tool;
  onEdit: () => void;
}) {
  const remove = useMutation(api.tools.remove);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const ownsTool = tool.ownerId === current._id;

  function removeTool() {
    if (!window.confirm(`Remove “${tool.name}” from the board?`)) return;
    setError("");
    startTransition(async () => {
      try {
        await remove({ toolId: tool._id });
      } catch (caught) {
        setError(messageFrom(caught));
      }
    });
  }

  return (
    <li className="tool-card">
      <div className="card-topline">
        <span className="category-chip">{categoryLabel(tool.category)}</span>
        <span className={`availability availability-${tool.availability}`}>
          {tool.availability}
        </span>
      </div>
      <h3>{tool.name}</h3>
      <p className="tool-condition">{conditionLabel(tool.condition)} condition</p>
      <p className="tool-description">{tool.description}</p>
      {tool.location ? <p className="tool-condition">Near {tool.location}</p> : null}
      <p className="owner-line">
        Shared by {ownsTool ? "you" : (tool.owner?.name ?? "a neighbor")}
        {tool.owner?.trustedLender ? <span className="trusted-badge">Trusted Lender</span> : null}
      </p>
      <div className="card-actions">
        {ownsTool ? (
          <>
            <button className="text-button" type="button" onClick={onEdit}>
              Edit Listing
            </button>
            <button
              className="text-button text-button-danger"
              type="button"
              onClick={removeTool}
              disabled={pending}
            >
              {pending ? "Removing…" : "Remove"}
            </button>
          </>
        ) : tool.availability === "overdue" ? (
          <p className="tool-condition">Unavailable until returned.</p>
        ) : (
          <RequestForm toolId={tool._id} available={tool.availability === "available"} />
        )}
        {current.role === "admin" && !ownsTool ? (
          <button
            className="text-button text-button-danger"
            type="button"
            onClick={removeTool}
            disabled={pending}
          >
            {pending ? "Removing…" : "Admin Remove"}
          </button>
        ) : null}
      </div>
      <p className="form-error" aria-live="polite">
        {error}
      </p>
    </li>
  );
}

function ToolForm({
  tool,
  onDone,
  onCancel,
}: {
  tool: Tool | null;
  onDone: () => void;
  onCancel: () => void;
}) {
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const submitting = useRef(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const input = {
      name: String(data.get("name")),
      category: String(data.get("category")) as ToolCategory,
      condition: String(data.get("condition")) as ToolCondition,
      description: String(data.get("description")),
      location: String(data.get("location")),
    };
    startTransition(async () => {
      try {
        if (tool) await update({ toolId: tool._id, ...input });
        else await create(input);
        form.reset();
        onDone();
      } catch (caught) {
        if (process.env.NODE_ENV === "development")
          console.error("Tool listing save failed", caught);
        setError(toolSaveMessage(caught));
      } finally {
        submitting.current = false;
      }
    });
  }

  return (
    <form className="panel-form" onSubmit={submit}>
      <h3>{tool ? "Edit Your Listing" : "Share a Tool"}</h3>
      <label htmlFor="tool-name">Tool Name</label>
      <input
        id="tool-name"
        name="name"
        defaultValue={tool?.name}
        minLength={2}
        maxLength={80}
        required
        autoComplete="off"
        placeholder="Cordless drill…"
      />
      <div className="form-row">
        <div>
          <label htmlFor="tool-category">Category</label>
          <select id="tool-category" name="category" defaultValue={tool?.category ?? "power-tools"}>
            {CATEGORIES.slice(1).map((category) => (
              <option key={category} value={category}>
                {categoryLabel(category)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="tool-condition">Condition</label>
          <select id="tool-condition" name="condition" defaultValue={tool?.condition ?? "good"}>
            <option value="like-new">Like New</option>
            <option value="good">Good</option>
            <option value="fair">Fair</option>
          </select>
        </div>
      </div>
      <label htmlFor="tool-location">Approximate Neighborhood</label>
      <input
        id="tool-location"
        name="location"
        defaultValue={tool?.location ?? ""}
        minLength={2}
        maxLength={80}
        required
        autoComplete="address-level3"
        placeholder="e.g. North Park"
      />
      <label htmlFor="tool-description">Short Description</label>
      <textarea
        id="tool-description"
        name="description"
        defaultValue={tool?.description}
        minLength={10}
        maxLength={500}
        required
        autoComplete="off"
        placeholder="18V drill with two batteries…"
      />
      <p className="form-error" aria-live="polite">
        {error}
      </p>
      <button className="button button-primary" type="submit" disabled={pending}>
        {pending ? "Saving…" : tool ? "Save Listing" : "Publish Listing"}
      </button>
      <button
        className="button button-secondary"
        type="button"
        onClick={onCancel}
        disabled={pending}
      >
        Cancel
      </button>
    </form>
  );
}

function RequestForm({ toolId, available }: { toolId: Id<"tools">; available: boolean }) {
  const request = useMutation(api.loans.request);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setMessage("");
    startTransition(async () => {
      try {
        await request({
          toolId,
          startDate: Date.parse(`${String(data.get("startDate"))}T00:00:00Z`),
          endDate: Date.parse(`${String(data.get("endDate"))}T23:59:59Z`),
        });
        form.reset();
        setMessage("Request sent to the lender.");
      } catch (caught) {
        setMessage(messageFrom(caught));
      }
    });
  }

  return (
    <details className="request-disclosure">
      <summary className="text-button">
        {available ? "Request to Borrow" : "Check Future Dates"}
      </summary>
      <form className="request-form" onSubmit={submit}>
        <label htmlFor={`start-${toolId}`}>Start Date</label>
        <input id={`start-${toolId}`} name="startDate" type="date" required autoComplete="off" />
        <label htmlFor={`end-${toolId}`}>End Date</label>
        <input id={`end-${toolId}`} name="endDate" type="date" required autoComplete="off" />
        <button className="button button-primary button-small" type="submit" disabled={pending}>
          {pending ? "Sending…" : "Send Request"}
        </button>
        <p className="form-message" aria-live="polite">
          {message}
        </p>
      </form>
    </details>
  );
}

function messageFrom(error: unknown): string {
  return mutationErrorMessage(error, "Something went wrong. Try again.");
}

function toolSaveMessage(error: unknown): string {
  if (error instanceof ConvexError && typeof error.data === "object" && error.data !== null) {
    const data = error.data as { code?: unknown; message?: unknown };
    if (data.code === "INVALID_INPUT" && typeof data.message === "string") return data.message;
    if (data.code === "FORBIDDEN") return "You can only edit your own listings.";
    if (data.code === "UNAUTHENTICATED") return "Please sign in and try again.";
    if (data.code === "NOT_FOUND") return "This listing is no longer available. Refresh the page.";
  }
  return "Could not save the listing. Please refresh the page and try again.";
}
