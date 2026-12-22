"use client";

import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { categoryLabel } from "@/lib/labels";

interface PublicTool {
  _id: Id<"tools">;
  name: string;
  category: string;
}

export function PublicTools() {
  const tools = useQuery(api.tools.listPublicAvailable) as PublicTool[] | undefined;

  if (tools === undefined) {
    return (
      <div className="skeleton-grid" aria-label="Loading available tools">
        <span className="skeleton-card" />
        <span className="skeleton-card" />
        <span className="skeleton-card" />
      </div>
    );
  }
  if (tools.length === 0) {
    return (
      <p className="state-message">No tools are available yet. Sign in to list the first one.</p>
    );
  }
  return (
    <ul className="tool-grid" aria-live="polite">
      {tools.map((tool) => (
        <li className="public-tool-card" key={tool._id}>
          <span className="category-chip">{categoryLabel(tool.category)}</span>
          <h3>{tool.name}</h3>
          <p>Available to borrow</p>
        </li>
      ))}
    </ul>
  );
}
