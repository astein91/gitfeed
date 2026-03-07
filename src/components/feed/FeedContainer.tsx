"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import type { FeedItem } from "@/types/database";
import { useAuth } from "@/components/providers/AuthProvider";
import { PostCard } from "./PostCard";
import { PostCardSkeleton } from "./PostCardSkeleton";

type FeedTab = "trending" | "for-you";

export function FeedContainer() {
  const { user, loading: authLoading } = useAuth();
  const [tab, setTab] = useState<FeedTab>("trending");
  const [items, setItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [hasContext, setHasContext] = useState<boolean | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const observerRef = useRef<IntersectionObserver | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Check if user has context set up
  useEffect(() => {
    if (!user) {
      setHasContext(null);
      return;
    }
    fetch("/api/context")
      .then((r) => r.json())
      .then((data) => {
        setHasContext(
          data.contexts?.length > 0 && data.contexts[0].projects?.length > 0,
        );
      })
      .catch(() => setHasContext(false));
  }, [user]);

  // Debounce search input
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [searchQuery]);

  const fetchTrending = useCallback(
    async (cursor: number = 0, append: boolean = false, query?: string) => {
      if (append) setLoadingMore(true);
      else setLoading(true);

      try {
        const params = new URLSearchParams({
          cursor: cursor.toString(),
          limit: "20",
        });
        if (query) params.set("q", query);

        const res = await fetch(`/api/feed?${params}`);
        const data = await res.json();

        if (append) {
          setItems((prev) => [...prev, ...(data.items || [])]);
        } else {
          setItems(data.items || []);
        }
        setNextCursor(data.next_cursor ?? null);
      } catch (err) {
        console.error("Failed to fetch feed:", err);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [],
  );

  const fetchPersonalized = useCallback(async () => {
    setLoading(true);
    setNextCursor(null);
    try {
      const res = await fetch("/api/search/personalized", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      setItems(data.items || []);
    } catch (err) {
      console.error("Failed to fetch personalized feed:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch on tab/filter/search change
  useEffect(() => {
    if (tab === "trending") {
      fetchTrending(0, false, debouncedQuery || undefined);
    } else if (tab === "for-you" && user && hasContext) {
      fetchPersonalized();
    }
  }, [tab, debouncedQuery, fetchTrending, fetchPersonalized, user, hasContext]);

  // Infinite scroll observer (trending only)
  useEffect(() => {
    if (tab !== "trending") return;

    if (observerRef.current) observerRef.current.disconnect();

    observerRef.current = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && nextCursor && !loadingMore) {
          fetchTrending(nextCursor, true, debouncedQuery || undefined);
        }
      },
      { threshold: 0.1 },
    );

    if (sentinelRef.current) {
      observerRef.current.observe(sentinelRef.current);
    }

    return () => observerRef.current?.disconnect();
  }, [tab, nextCursor, loadingMore, fetchTrending, debouncedQuery]);

  const showForYouCTA = tab === "for-you" && (!user || !hasContext);

  return (
    <div>
      {/* Tab toggle */}
      <div className="flex items-center gap-1 mb-4 border-b border-zinc-800">
        <button
          onClick={() => setTab("trending")}
          className={`px-4 py-2 text-sm font-medium transition-colors border-b-2 -mb-px ${
            tab === "trending"
              ? "border-emerald-400 text-emerald-400"
              : "border-transparent text-zinc-500 hover:text-zinc-300"
          }`}
        >
          Trending
        </button>
        <button
          onClick={() => setTab("for-you")}
          className={`px-4 py-2 text-sm font-medium transition-colors border-b-2 -mb-px ${
            tab === "for-you"
              ? "border-emerald-400 text-emerald-400"
              : "border-transparent text-zinc-500 hover:text-zinc-300"
          }`}
        >
          For You
        </button>
      </div>

      {/* Search bar (trending tab only) */}
      {tab === "trending" && (
        <div className="relative mb-4">
          <svg
            className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search trending repos..."
            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg pl-10 pr-4 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600 transition-colors"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
      )}

      {/* For You CTA */}
      {showForYouCTA && (
        <div className="py-8">
          <div className="border border-zinc-800 rounded-2xl bg-zinc-900/80 px-8 py-10 text-center">
            <div className="text-4xl mb-4">
              {!user ? "\u{1F512}" : "\u{1F9E0}"}
            </div>
            <h2 className="text-xl font-bold text-zinc-100 mb-2">
              {!user
                ? "Get personalized repo recommendations"
                : "Connect your dev context"}
            </h2>
            <p className="text-zinc-400 text-sm max-w-md mx-auto mb-6">
              {!user
                ? "Sign in and connect Claude Code to automatically discover repos relevant to what you're building."
                : "Let Claude Code scan your machine to understand your projects, then we'll match trending repos to your stack and goals."}
            </p>

            {!user ? (
              <div className="space-y-4">
                <p className="text-zinc-500 text-xs">
                  Sign in with your email to get started
                </p>
              </div>
            ) : (
              <div className="space-y-6 max-w-md mx-auto">
                <div className="flex items-start gap-4 text-left">
                  <div className="flex-shrink-0 w-7 h-7 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 text-xs font-bold">
                    1
                  </div>
                  <div>
                    <p className="text-sm text-zinc-200 font-medium">Open Claude Code</p>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      In any terminal, run <code className="bg-zinc-800 px-1.5 py-0.5 rounded text-emerald-400 text-[11px]">claude</code> to start a session
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4 text-left">
                  <div className="flex-shrink-0 w-7 h-7 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 text-xs font-bold">
                    2
                  </div>
                  <div>
                    <p className="text-sm text-zinc-200 font-medium">Paste the context prompt</p>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Click <strong className="text-zinc-300">&quot;Context&quot;</strong> in the header above, then use <strong className="text-zinc-300">&quot;Import from Claude Code&quot;</strong> to copy the prompt
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4 text-left">
                  <div className="flex-shrink-0 w-7 h-7 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 text-xs font-bold">
                    3
                  </div>
                  <div>
                    <p className="text-sm text-zinc-200 font-medium">Paste the JSON response back</p>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Claude will scan your projects and return a JSON summary. Paste it back and save &mdash; we&apos;ll handle the rest.
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-zinc-800">
                  <p className="text-xs text-zinc-600">
                    Your context stays private. We only use it to rank trending repos by relevance to your work.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Feed items */}
      {!showForYouCTA && (
        <>
          {loading ? (
            <div className="space-y-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <PostCardSkeleton key={i} />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="text-center py-16">
              <p className="text-zinc-500 text-sm">
                {tab === "trending"
                  ? "No posts yet for this category. The pipeline runs daily."
                  : "No matching repos found. Try updating your project context."}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {items.map((item) => (
                <PostCard key={item.repo_id ?? item.post_id} item={item} />
              ))}

              {loadingMore && (
                <div className="space-y-4">
                  <PostCardSkeleton />
                  <PostCardSkeleton />
                </div>
              )}

              {/* Infinite scroll sentinel (trending only) */}
              {tab === "trending" && <div ref={sentinelRef} className="h-4" />}

              {tab === "trending" && !nextCursor && items.length > 0 && (
                <p className="text-center text-zinc-600 text-xs py-4">
                  You&apos;ve reached the end
                </p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
