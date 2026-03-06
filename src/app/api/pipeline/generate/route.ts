import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchReadme } from "@/lib/github/client";
import { generatePost } from "@/lib/ai/generate-post";
import { computeSignal } from "@/lib/scoring/signals";
import { CATEGORIES } from "@/lib/constants";

export const maxDuration = 120;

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
        multi_signal_bonus,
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

    // Filter out repos that already have any post
    const repoIds = topRepos.map((r) => r.repo_id);
    const { data: existingPosts } = await db
      .from("agent_posts")
      .select("repo_id")
      .in("repo_id", repoIds);

    const existingPostRepoIds = new Set(
      (existingPosts || []).map((p) => p.repo_id),
    );
    const toGenerate = topRepos
      .filter((r) => !existingPostRepoIds.has(r.repo_id))
      .slice(0, 50);

    let generated = 0;

    for (const entry of toGenerate) {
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

      try {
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
          multi_signal_bonus: entry.multi_signal_bonus,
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
          model_used: "claude-haiku-4-5-20251001",
          pipeline_run_id: pipelineRunId,
        });

        generated++;
        console.log(`Generated post for ${repo.full_name}`);
      } catch (err) {
        console.error(`Failed to generate post for ${repo.full_name}:`, err);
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
