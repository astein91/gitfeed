import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { semanticSearch } from "@/lib/ai/semantic-search";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const q = searchParams.get("q")?.trim();
  const cursor = parseInt(searchParams.get("cursor") || "0");
  const limit = Math.min(parseInt(searchParams.get("limit") || "20"), 50);

  const db = createServerClient();

  // Semantic search mode: Gemini ranks repos by relevance
  if (q) {
    // Fetch all scored feed items as candidates
    const { data: candidates, error: candError } = await db
      .from("feed_view")
      .select("post_id, full_name, description, title, language, topics, stars, score")
      .gte("stars", 200)
      .order("score", { ascending: false })
      .limit(200);

    if (candError) {
      return NextResponse.json({ error: candError.message }, { status: 500 });
    }

    const rankedIds = await semanticSearch(q, candidates || []);

    if (rankedIds.length === 0) {
      return NextResponse.json({ items: [], next_cursor: null });
    }

    // Fetch full feed items for the matched IDs
    const { data: items, error } = await db
      .from("feed_view")
      .select("*")
      .in("post_id", rankedIds);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Preserve Gemini's ranking order
    const orderMap = new Map(rankedIds.map((id, i) => [id, i]));
    const sorted = (items || []).sort(
      (a, b) => (orderMap.get(a.post_id) ?? 999) - (orderMap.get(b.post_id) ?? 999),
    );

    return NextResponse.json({ items: sorted, next_cursor: null });
  }

  // Default: trending feed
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
