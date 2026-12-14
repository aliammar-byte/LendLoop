"use client";

import { useMutation } from "convex/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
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

export function ToolBoard({
  current,
  tools,
  mode,
}: {
  current: CurrentUser;
  tools: Tool[] | undefined;
  mode: "all" | "mine";
}) {
  const params = useSearchParams();
  const selectedCategory = params.get("category") ?? "all";
  const [editing, setEditing] = useState<Tool | null>(null);
  const shownTools = (tools ?? []).filter(
    (tool) =>
      (mode === "all" || tool.ownerId === current._id) &&
      (selectedCategory === "all" || tool.category === selectedCategory),
  );

  return (
    <section className="dashboard-content" aria-labelledby="tool-board-heading">
      <div className="content-heading">
        <div>
          <p className="eyebrow">{mode === "mine" ? "Your Shared Gear" : "Browse the Board"}</p>
          <h2 id="tool-board-heading">{mode === "mine" ? "My Listings" : "All Tools"}</h2>
        </div>
        <details className="form-disclosure" open={editing !== null}>
          <summary className="button button-primary">
            {editing ? "Edit Listing" : "List a Tool"}
          </summary>
          <ToolForm tool={editing} onDone={() => setEditing(null)} />
        </details>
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

      {tools === undefined ? <p className="state-message">Loading tools…</p> : null}
      {tools !== undefined && shownTools.length === 0 ? (
        <p className="state-message">
          {mode === "mine" ? "You haven’t listed a tool yet." : "No tools match this category."}
        </p>
      ) : null}
      <ul className="tool-grid dashboard-tool-grid" aria-live="polite">
        {shownTools.map((tool) => (
          <ToolCard current={current} key={tool._id} tool={tool} onEdit={() => setEditing(tool)} />
        ))}
      </ul>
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

function ToolForm({ tool, onDone }: { tool: Tool | null; onDone: () => void }) {
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = event.currentTarget;
    const data = new FormData(form);
    const input = {
      name: String(data.get("name")),
      category: String(data.get("category")) as ToolCategory,
      condition: String(data.get("condition")) as ToolCondition,
      description: String(data.get("description")),
    };
    startTransition(async () => {
      try {
        if (tool) await update({ toolId: tool._id, ...input });
        else await create(input);
        form.reset();
        onDone();
      } catch (caught) {
        setError(messageFrom(caught));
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
  return error instanceof Error
    ? error.message.replace(/^.*Uncaught ConvexError:\s*/, "")
    : "Something went wrong. Try again.";
}
