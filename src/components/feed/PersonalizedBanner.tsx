"use client";

import { useState } from "react";

interface PersonalizedBannerProps {
  queryCount: number;
  resultCount: number;
  queries?: string[];
}

export function PersonalizedBanner({
  queryCount,
  resultCount,
  queries = [],
}: PersonalizedBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  const [expanded, setExpanded] = useState(false);

  if (dismissed) return null;

  return (
    <div className="bg-emerald-950/30 border border-emerald-900/50 rounded-lg px-4 py-3 mb-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-emerald-400 font-medium">
            Based on your projects
          </p>
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-xs text-zinc-500 hover:text-zinc-300 mt-0.5 transition-colors"
          >
            {queryCount} semantic queries matched {resultCount} repos
            <span className="ml-1">{expanded ? "\u25B4" : "\u25BE"}</span>
          </button>
        </div>
        <button
          onClick={() => setDismissed(true)}
          className="text-zinc-600 hover:text-zinc-400 text-xs"
        >
          Dismiss
        </button>
      </div>

      {expanded && queries.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {queries.map((q, i) => (
            <span
              key={i}
              className="text-xs bg-zinc-800 border border-zinc-700 rounded-full px-3 py-1 text-zinc-400"
            >
              {q}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
