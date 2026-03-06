import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchTrendingRepos } from "@/lib/github/trending";
import { scoreAllRepos } from "@/lib/scoring/rank";
import { upsertDiscoveredRepo } from "@/lib/discovery/upsert";

export const maxDuration = 60;

export async function POST(request: Request) {
  // Verify cron secret
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = createAdminClient();

  try {
    // Stage 1: Fetch trending repos from GitHub
    const repos = await fetchTrendingRepos();

    let upsertedCount = 0;
    for (const repo of repos) {
      const id = await upsertDiscoveredRepo(db, repo, "github_search");
      if (id !== null) upsertedCount++;
    }

    // Stage 2: Score all repos
    const scoredCount = await scoreAllRepos();

    return NextResponse.json({
      success: true,
      repos_fetched: upsertedCount,
      repos_scored: scoredCount,
    });
  } catch (error) {
    console.error("Fetch pipeline error:", error);
    return NextResponse.json(
      { error: String(error) },
      { status: 500 },
    );
  }
}
