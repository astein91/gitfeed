import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { personalizeFeed, blendResults } from "@/lib/ai/personalize-feed";
import type { FeedSummary } from "@/lib/ai/personalize-feed";
import type { UserContext } from "@/types/search";

export const maxDuration = 300;

export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();

  // Get all users with contexts
  const { data: contexts, error: ctxError } = await admin
    .from("user_contexts")
    .select("*")
    .eq("label", "default");

  if (ctxError) {
    return NextResponse.json(
      { error: `Failed to load contexts: ${ctxError.message}` },
      { status: 500 },
    );
  }

  if (!contexts || contexts.length === 0) {
    return NextResponse.json({ users_processed: 0, message: "No user contexts found" });
  }

  // Load recent feed items (last 7 days) once, shared across all users
  const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data: feedRows, error: feedError } = await admin
    .from("feed_view")
    .select("post_id, full_name, description, title, summary, stars, language, topics, score")
    .gte("generated_at", cutoff)
    .order("generated_at", { ascending: false })
    .limit(200);

  if (feedError || !feedRows || feedRows.length === 0) {
    return NextResponse.json(
      { error: `Failed to load feed: ${feedError?.message ?? "no items"}` },
      { status: 500 },
    );
  }

  const feedItems = feedRows as FeedSummary[];

  let processed = 0;
  let failed = 0;

  for (const ctx of contexts as UserContext[]) {
    try {
      const aiRanked = await personalizeFeed(feedItems, ctx.projects, ctx.interests);
      if (aiRanked.length === 0) continue;

      const scoreMap = new Map(
        feedItems.map((f) => [f.post_id, f.score ?? 0]),
      );
      const ranked = blendResults(aiRanked, scoreMap);

      // Delete old cache for this user
      await admin
        .from("personalized_feed_cache")
        .delete()
        .eq("user_id", ctx.user_id);

      // Insert new cache rows
      const rows = ranked.map((r) => ({
        user_id: ctx.user_id,
        post_id: r.post_id,
        relevance_reason: r.relevance_reason,
        relevance_score: r.relevance_score,
        computed_at: new Date().toISOString(),
      }));

      const { error: insertError } = await admin
        .from("personalized_feed_cache")
        .insert(rows);

      if (insertError) {
        console.error(`Cache insert failed for user ${ctx.user_id}:`, insertError.message);
        failed++;
        continue;
      }

      processed++;
    } catch (e) {
      console.error(`Personalization failed for user ${ctx.user_id}:`, e);
      failed++;
    }
  }

  console.log(`Personalize-all: ${processed} users cached, ${failed} failed`);

  return NextResponse.json({
    users_processed: processed,
    users_failed: failed,
    total_users: contexts.length,
  });
}
