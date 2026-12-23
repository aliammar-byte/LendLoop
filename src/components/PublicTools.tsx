"use client";

import { usePaginatedQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { categoryLabel } from "@/lib/labels";

interface PublicTool {
  _id: Id<"tools">;
  name: string;
  category: string;
}

export function PublicTools({ initialTools }: { initialTools: PublicTool[] }) {
  const { results, status, loadMore } = usePaginatedQuery(
    api.tools.listPublicPage,
    {},
    { initialNumItems: 20 },
  );
  const tools = status === "LoadingFirstPage" ? initialTools : (results as PublicTool[]);

  if (status === "LoadingFirstPage" && tools.length === 0) {
    return (
      <div className="skeleton-grid" role="status" aria-label="Loading available tools">
        <span className="skeleton-card" />
        <span className="skeleton-card" />
        <span className="skeleton-card" />
      </div>
    );
  }
  if (tools.length === 0 && status === "Exhausted") {
    return (
      <p className="state-message">No tools are available yet. Sign in to list the first one.</p>
    );
  }
  return (
    <>
      <ul className="tool-grid" aria-live="polite">
        {tools.map((tool) => (
          <li className="public-tool-card" key={tool._id}>
            <span className="category-chip">{categoryLabel(tool.category)}</span>
            <h3>{tool.name}</h3>
            <p>Available to borrow</p>
          </li>
        ))}
      </ul>
      {tools.length === 0 ? (
        <p className="state-message">
          No available tools in this page. Load more to continue browsing.
        </p>
      ) : null}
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
    </>
  );
}
