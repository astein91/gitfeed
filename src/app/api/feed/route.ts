import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { searchReposSemantic } from "@/lib/search/fts";
import type { FeedItem, RepoSearchItem } from "@/types/database";

function toFeedItem(r: RepoSearchItem): FeedItem {
  return {
    post_id: r.post_id ?? 0,
    repo_id: r.repo_id,
    full_name: r.full_name,
    description: r.description,
    language: r.language,
    topics: r.topics,
    stars: r.stars,
    forks: r.forks,
    owner_avatar: r.owner_avatar,
    homepage: r.homepage,
    pushed_at: r.pushed_at,
    title: r.title,
    summary: r.summary,
    target_audience: "",
    category: "",
    signal: r.signal,
    period: "daily",
    generated_at: r.created_at,
    repo_created_at: r.created_at,
    star_velocity: r.star_velocity,
    score: r.score,
    star_acceleration_z: r.star_acceleration_z,
    has_post: r.has_post,
  };
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const q = searchParams.get("q")?.trim();
  const cursor = parseInt(searchParams.get("cursor") || "0");
  const limit = Math.min(parseInt(searchParams.get("limit") || "20"), 50);

  // Search mode: embed query → pgvector cosine similarity
  if (q) {
    const results = await searchReposSemantic(q, limit);
    const items = results.map(toFeedItem);
    return NextResponse.json({ items, next_cursor: null });
  }

  // Default: trending feed
  const db = createServerClient();
  const { data, error } = await db
    .from("feed_view")
    .select("*")
    .gte("stars", 200)
    .order("score", { ascending: false })
    .order("generated_at", { ascending: false })
    .range(cursor, cursor + limit - 1);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    items: data || [],
    next_cursor: data && data.length === limit ? cursor + limit : null,
  });
}
