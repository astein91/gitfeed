import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = createAdminClient();

  const { data: run, error: runError } = await db
    .from("pipeline_runs")
    .insert({ status: "running" })
    .select("id")
    .single();

  if (runError) {
    return NextResponse.json(
      { error: "Failed to create pipeline run" },
      { status: 500 },
    );
  }

  const baseUrl = new URL(request.url).origin;
  const headers = { Authorization: `Bearer ${process.env.CRON_SECRET}` };

  try {
    // Stage 1: Discovery — GH Archive + Hacker News + Reddit (parallel)
    const [ghArchiveRes, hnRes, redditRes] = await Promise.allSettled([
      fetch(`${baseUrl}/api/pipeline/discover/gharchive`, {
        method: "POST",
        headers,
      }),
      fetch(`${baseUrl}/api/pipeline/discover/hackernews`, {
        method: "POST",
        headers,
      }),
      fetch(`${baseUrl}/api/pipeline/discover/reddit`, {
        method: "POST",
        headers,
      }),
    ]);

    const ghArchiveResult = ghArchiveRes.status === "fulfilled" && ghArchiveRes.value.ok
      ? await ghArchiveRes.value.json()
      : { upserted: 0, error: ghArchiveRes.status === "rejected" ? ghArchiveRes.reason : "failed" };

    const hnResult = hnRes.status === "fulfilled" && hnRes.value.ok
      ? await hnRes.value.json()
      : { upserted: 0, error: hnRes.status === "rejected" ? hnRes.reason : "failed" };

    const redditResult = redditRes.status === "fulfilled" && redditRes.value.ok
      ? await redditRes.value.json()
      : { upserted: 0, error: redditRes.status === "rejected" ? redditRes.reason : "failed" };

    console.log(`Daily discovery: GH Archive=${ghArchiveResult.upserted}, HN=${hnResult.upserted}, Reddit=${redditResult.upserted}`);

    // Stage 2: Fetch trending from GitHub search
    const fetchRes = await fetch(`${baseUrl}/api/pipeline/fetch`, {
      method: "POST",
      headers,
    });

    if (!fetchRes.ok) {
      const body = await fetchRes.text();
      throw new Error(`Fetch stage failed: ${body}`);
    }

    const fetchResult = await fetchRes.json();

    // Stage 3: Score all repos
    const scoreRes = await fetch(`${baseUrl}/api/pipeline/score`, {
      method: "POST",
      headers,
    });

    if (!scoreRes.ok) {
      const body = await scoreRes.text();
      throw new Error(`Score stage failed: ${body}`);
    }

    const scoreResult = await scoreRes.json();

    // Stage 4: Generate posts
    const genRes = await fetch(`${baseUrl}/api/pipeline/generate`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ pipeline_run_id: run.id }),
    });

    if (!genRes.ok) {
      const body = await genRes.text();
      throw new Error(`Generate stage failed: ${body}`);
    }

    const genResult = await genRes.json();

    // Stage 5: Personalize feeds for all users with contexts
    const personalizeRes = await fetch(`${baseUrl}/api/pipeline/personalize-all`, {
      method: "POST",
      headers,
    });

    const personalizeResult = personalizeRes.ok
      ? await personalizeRes.json()
      : { users_processed: 0, error: "personalize stage failed" };

    console.log(`Personalization: ${personalizeResult.users_processed} users cached`);

    // Update pipeline run
    const totalDiscovered = (ghArchiveResult.upserted || 0) + (hnResult.upserted || 0) + (redditResult.upserted || 0);
    await db
      .from("pipeline_runs")
      .update({
        status: "completed",
        finished_at: new Date().toISOString(),
        repos_fetched: fetchResult.repos_fetched + totalDiscovered,
        repos_scored: scoreResult.repos_scored,
        posts_generated: genResult.posts_generated,
      })
      .eq("id", run.id);

    return NextResponse.json({
      success: true,
      pipeline_run_id: run.id,
      discovery: {
        gharchive: ghArchiveResult.upserted || 0,
        hackernews: hnResult.upserted || 0,
        reddit: redditResult.upserted || 0,
      },
      repos_fetched: fetchResult.repos_fetched,
      repos_scored: scoreResult.repos_scored,
      posts_generated: genResult.posts_generated,
      users_personalized: personalizeResult.users_processed || 0,
    });
  } catch (error) {
    await db
      .from("pipeline_runs")
      .update({
        status: "failed",
        finished_at: new Date().toISOString(),
        error: String(error),
      })
      .eq("id", run.id);

    console.error("Daily cron error:", error);
    return NextResponse.json(
      { error: String(error) },
      { status: 500 },
    );
  }
}
