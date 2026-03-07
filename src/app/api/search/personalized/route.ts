import { NextRequest, NextResponse } from "next/server";
import { createAuthServerClient } from "@/lib/supabase/auth-server";
import { createAdminClient } from "@/lib/supabase/admin";
import { personalizeFeed, blendResults } from "@/lib/ai/personalize-feed";
import type { FeedSummary } from "@/lib/ai/personalize-feed";
import type { UserContext } from "@/types/search";

export async function POST(request: NextRequest) {
  const supabase = await createAuthServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const contextId = body.context_id as number | undefined;

  // Load user context
  const admin = createAdminClient();
  let contextQuery = admin
    .from("user_contexts")
    .select("*")
    .eq("user_id", user.id);

  if (contextId) {
    contextQuery = contextQuery.eq("id", contextId);
  } else {
    contextQuery = contextQuery.eq("label", "default");
  }

  const { data: contexts, error: ctxError } = await contextQuery.limit(1);

  if (ctxError || !contexts?.length) {
    return NextResponse.json(
      { error: "No context found. Set up your project context first." },
      { status: 404 },
    );
  }

  const ctx = contexts[0] as UserContext;

  // Check cache: serve if cache exists and is fresher than context
  const { data: cached } = await admin
    .from("personalized_feed_cache")
    .select("post_id, relevance_reason, relevance_score, computed_at")
    .eq("user_id", user.id)
    .order("relevance_score", { ascending: false });

  if (cached && cached.length > 0) {
    const cacheTime = new Date(cached[0].computed_at).getTime();
    const contextTime = new Date(ctx.updated_at).getTime();

    const cacheAge = Date.now() - cacheTime;
    const maxAge = 12 * 60 * 60 * 1000; // 12 hours
    // Cache is valid if computed after last context update AND less than 12h old
    if (cacheTime >= contextTime && cacheAge < maxAge) {
      // Join cached post_ids with full feed data
      const postIds = cached.map((c) => c.post_id);
      const { data: feedRows } = await admin
        .from("feed_view")
        .select("*")
        .in("post_id", postIds);

      if (feedRows && feedRows.length > 0) {
        const feedMap = new Map(feedRows.map((f) => [f.post_id, f]));
        const items = cached
          .map((c) => {
            const feed = feedMap.get(c.post_id);
            if (!feed) return null;
            return {
              ...feed,
              relevance_reason: c.relevance_reason,
              relevance_score: c.relevance_score,
            };
          })
          .filter(Boolean);

        return NextResponse.json({
          items,
          total: items.length,
          cached: true,
        });
      }
    }
  }

  // No valid cache — compute on-demand with Gemini full-feed scan (last 7 days)
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data: feedRows, error: feedError } = await admin
    .from("feed_view")
    .select("post_id, full_name, description, title, summary, stars, language, topics, score")
    .gte("generated_at", cutoff)
    .order("generated_at", { ascending: false })
    .limit(200);

  if (feedError || !feedRows || feedRows.length === 0) {
    return NextResponse.json({ items: [], total: 0 });
  }

  const feedItems = feedRows as FeedSummary[];

  let ranked;
  try {
    const aiRanked = await personalizeFeed(feedItems, ctx.projects, ctx.interests);
    const scoreMap = new Map(
      feedItems.map((f) => [f.post_id, f.score ?? 0]),
    );
    ranked = blendResults(aiRanked, scoreMap);
  } catch (e) {
    console.error("Personalization failed, returning empty:", e);
    return NextResponse.json({ items: [], total: 0 });
  }

  if (ranked.length === 0) {
    return NextResponse.json({ items: [], total: 0 });
  }

  // Join ranked post_ids with full feed data
  const feedMap = new Map(feedItems.map((f) => [f.post_id, f]));
  const { data: fullFeedRows } = await admin
    .from("feed_view")
    .select("*")
    .in(
      "post_id",
      ranked.map((r) => r.post_id),
    );

  const fullMap = new Map((fullFeedRows ?? []).map((f) => [f.post_id, f]));
  const items = ranked
    .map((r) => {
      const feed = fullMap.get(r.post_id);
      if (!feed) return null;
      return {
        ...feed,
        relevance_reason: r.relevance_reason,
        relevance_score: r.relevance_score,
      };
    })
    .filter(Boolean);

  // Write results to cache for next time
  if (ranked.length > 0) {
    await admin
      .from("personalized_feed_cache")
      .delete()
      .eq("user_id", user.id);

    const cacheRows = ranked.map((r) => ({
      user_id: user.id,
      post_id: r.post_id,
      relevance_reason: r.relevance_reason,
      relevance_score: r.relevance_score,
      computed_at: new Date().toISOString(),
    }));

    await admin.from("personalized_feed_cache").insert(cacheRows);
  }

  return NextResponse.json({
    items,
    total: items.length,
    cached: false,
  });
}
