import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchTrendingRepos } from "@/lib/github/trending";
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
    // Fetch trending repos from GitHub and upsert
    const repos = await fetchTrendingRepos();

    // Upsert in parallel batches of 10
    let upsertedCount = 0;
    const BATCH = 10;
    for (let i = 0; i < repos.length; i += BATCH) {
      const batch = repos.slice(i, i + BATCH);
      const results = await Promise.allSettled(
        batch.map((repo) => upsertDiscoveredRepo(db, repo, "github_search")),
      );
      for (const r of results) {
        if (r.status === "fulfilled" && r.value !== null) upsertedCount++;
      }
    }

    return NextResponse.json({
      success: true,
      repos_fetched: upsertedCount,
    });
  } catch (error) {
    console.error("Fetch pipeline error:", error);
    return NextResponse.json(
      { error: String(error) },
      { status: 500 },
    );
  }
}
