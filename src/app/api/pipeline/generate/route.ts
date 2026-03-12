import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchReadme } from "@/lib/github/client";
import { generatePost } from "@/lib/ai/generate-post";
import { computeSignal } from "@/lib/scoring/signals";
import { CATEGORIES } from "@/lib/constants";

export const maxDuration = 60;

export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = createAdminClient();
  const body = await request.json().catch(() => ({}));
  const pipelineRunId = body.pipeline_run_id as number | undefined;

  try {
    const { data: topRepos, error: queryError } = await db
      .from("trending_scores")
      .select(
        `
        repo_id,
        score,
        star_velocity,
        star_acceleration_z,
        period,
        repos!inner (
          id,
          full_name,
          description,
          language,
          stars,
          forks,
          topics,
          created_at,
          first_seen_at
        )
      `,
      )
      .order("score", { ascending: false })
      .limit(80);

    if (queryError) throw queryError;
    if (!topRepos?.length) {
      return NextResponse.json({ success: true, posts_generated: 0 });
    }

    // Deduplicate by repo_id (keep highest-scored entry per repo)
    const uniqueByRepo = new Map<number, (typeof topRepos)[number]>();
    for (const r of topRepos) {
      if (!uniqueByRepo.has(r.repo_id)) uniqueByRepo.set(r.repo_id, r);
    }
    const dedupedRepos = [...uniqueByRepo.values()];

    // Filter out repos that already have any post
    const repoIds = dedupedRepos.map((r) => r.repo_id);
    const { data: existingPosts } = await db
      .from("agent_posts")
      .select("repo_id")
      .in("repo_id", repoIds);

    const existingPostRepoIds = new Set(
      (existingPosts || []).map((p) => p.repo_id),
    );
    // Limit to 10 posts per run (daily cadence, no need for more)
    const toGenerate = dedupedRepos
      .filter((r) => !existingPostRepoIds.has(r.repo_id))
      .slice(0, 10);

    // Generate posts in parallel batches of 3
    let generated = 0;
    const BATCH = 3;

    for (let i = 0; i < toGenerate.length; i += BATCH) {
      const batch = toGenerate.slice(i, i + BATCH);
      const results = await Promise.allSettled(
        batch.map(async (entry) => {
          const repo = entry.repos as unknown as {
            id: number;
            full_name: string;
            description: string | null;
            language: string | null;
            stars: number;
            forks: number;
            topics: string[];
            created_at: string;
            first_seen_at: string;
          };

          const readme = await fetchReadme(repo.full_name);

          const post = await generatePost({
            ...repo,
            star_velocity: entry.star_velocity,
            readme,
          });

          const category = (CATEGORIES as readonly string[]).includes(post.category)
            ? post.category
            : "Other";

          const signal = computeSignal({
            stars: repo.stars,
            star_acceleration_z: entry.star_acceleration_z,
            created_at: repo.created_at,
            first_seen_at: repo.first_seen_at,
          });

          await db.from("agent_posts").insert({
            repo_id: repo.id,
            title: post.title,
            summary: post.summary,
            target_audience: post.target_audience,
            category,
            signal,
            period: entry.period,
            model_used: "gemini-3.1-flash-lite-preview",
            pipeline_run_id: pipelineRunId,
          });

          // Sync category to repos table
          await db
            .from("repos")
            .update({ category })
            .eq("id", repo.id);

          console.log(`Generated post for ${repo.full_name}`);
        }),
      );

      for (const r of results) {
        if (r.status === "fulfilled") generated++;
        else console.error("Post generation failed:", r.reason);
      }
    }

    // Revalidate feed page
    revalidatePath("/feed");

    return NextResponse.json({
      success: true,
      posts_generated: generated,
    });
  } catch (error) {
    console.error("Generate pipeline error:", error);
    return NextResponse.json(
      { error: String(error) },
      { status: 500 },
    );
  }
}
