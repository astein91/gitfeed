import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAll } from "@/lib/supabase/fetch-all";
import { fetchReadme } from "@/lib/github/client";
import { embedTexts } from "@/lib/ai/embeddings";
import {
  computeStarAcceleration,
  computePopulationStats,
  computeDecay,
} from "@/lib/scoring/acceleration";

export async function scoreAllRepos(): Promise<number> {
  const db = createAdminClient();

  // Batch 1: all repos with at least 200 stars (paginated)
  const repos = await fetchAll(
    db.from("repos").select("*").gte("stars", 200),
  );
  if (!repos.length) return 0;

  // Batch 2: all snapshots from last 14 days (paginated)
  const fourteenDaysAgo = new Date(
    Date.now() - 14 * 86_400_000,
  ).toISOString();
  const allSnapshots = await fetchAll(
    db
      .from("repo_snapshots")
      .select("repo_id, stars, captured_at")
      .gte("captured_at", fourteenDaysAgo)
      .order("captured_at", { ascending: true }),
  );

  // Group snapshots by repo_id, deduplicating identical timestamps
  const snapshotsByRepo = new Map<
    number,
    { stars: number; captured_at: string }[]
  >();
  for (const s of allSnapshots) {
    const arr = snapshotsByRepo.get(s.repo_id);
    if (arr) {
      // Skip if same timestamp as the previous entry (backfill duplicates)
      if (arr[arr.length - 1].captured_at === s.captured_at) continue;
      arr.push(s);
    } else {
      snapshotsByRepo.set(s.repo_id, [s]);
    }
  }

  // Compute population stats once for cold-start blending
  const population = computePopulationStats(snapshotsByRepo);

  // Score all repos
  const scored: {
    repo_id: number;
    period: string;
    score: number;
    star_velocity: number;
    fork_velocity: number;
    star_acceleration_z: number;
    fork_acceleration_z: number;
    issue_acceleration_z: number;
    multi_signal_bonus: number;
    social_heat: number;
    novelty_factor: number;
    commit_freshness: number;
    size_discount: number;
    snapshots_used: number;
  }[] = [];

  for (const repo of repos) {
    const snapshots = snapshotsByRepo.get(repo.id) || [];

    // Star acceleration (relative velocity z-score with population blend)
    const starZ = computeStarAcceleration(snapshots, population);

    // Time decay based on latest snapshot age
    const latestSnapshot = snapshots.length > 0
      ? snapshots[snapshots.length - 1].captured_at
      : repo.updated_at;
    const decay = computeDecay(latestSnapshot);

    // Final score
    const score = starZ * decay;

    // Raw star velocity from latest 2 snapshots (kept for display)
    let starVelocity = 0;
    if (snapshots.length >= 2) {
      const curr = snapshots[snapshots.length - 1];
      const prev = snapshots[snapshots.length - 2];
      const dt =
        (new Date(curr.captured_at).getTime() -
          new Date(prev.captured_at).getTime()) /
        3_600_000;
      if (dt > 0) {
        starVelocity = (curr.stars - prev.stars) / dt;
      }
    }

    scored.push({
      repo_id: repo.id,
      period: "daily",
      score,
      star_velocity: starVelocity,
      fork_velocity: 0,
      star_acceleration_z: starZ,
      fork_acceleration_z: 0,
      issue_acceleration_z: 0,
      multi_signal_bonus: 0,
      social_heat: 0,
      novelty_factor: 0,
      commit_freshness: 0,
      size_discount: 0,
      snapshots_used: snapshots.length,
    });
  }

  // Insert scores
  const { error: insertError } = await db
    .from("trending_scores")
    .insert(scored);

  if (insertError) throw insertError;

  console.log(`Scored ${scored.length} repos`);

  // Fetch READMEs + generate embeddings for repos missing them (max 50 per run)
  await backfillEmbeddings(db);

  return scored.length;
}

function stripMarkdown(text: string): string {
  return text
    .replace(/<[^>]+>/g, "")              // strip HTML tags
    .replace(/^#{1,6}\s+.*$/gm, "")       // strip markdown headers
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")  // strip images
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // links → text only
    .replace(/```[\s\S]*?```/g, "")        // strip code blocks
    .replace(/`[^`]+`/g, (m) => m.slice(1, -1)) // inline code → text
    .replace(/[*_~]+/g, "")               // strip emphasis markers
    .replace(/\n{2,}/g, "\n")
    .trim();
}

export async function backfillReadmeExcerpts(
  db: ReturnType<typeof createAdminClient> = createAdminClient(),
) {
  const { data: missing } = await db
    .from("repos")
    .select("id, full_name")
    .is("readme_excerpt", null)
    .gte("stars", 200)
    .order("stars", { ascending: false })
    .limit(50);

  if (!missing?.length) return 0;

  console.log(`Fetching READMEs for ${missing.length} repos`);

  const BATCH = 10;
  for (let i = 0; i < missing.length; i += BATCH) {
    const batch = missing.slice(i, i + BATCH);
    const results = await Promise.allSettled(
      batch.map(async (repo) => {
        const raw = await fetchReadme(repo.full_name);
        const excerpt = raw ? stripMarkdown(raw).slice(0, 500) : "";
        return { id: repo.id, excerpt };
      }),
    );

    for (const result of results) {
      if (result.status === "fulfilled") {
        await db
          .from("repos")
          .update({ readme_excerpt: result.value.excerpt })
          .eq("id", result.value.id);
      }
    }
  }

  console.log(`Backfilled READMEs for up to ${missing.length} repos`);
  return missing.length;
}

function buildEmbeddingText(repo: {
  full_name: string;
  description: string | null;
  readme_excerpt: string | null;
  topics: string[] | null;
  language: string | null;
}): string {
  const parts = [
    `${repo.full_name}: ${repo.description ?? ""}`,
    repo.readme_excerpt ? repo.readme_excerpt.slice(0, 300) : "",
    repo.topics?.length ? `Topics: ${repo.topics.join(", ")}` : "",
    repo.language ? `Language: ${repo.language}` : "",
  ];
  return parts.filter(Boolean).join(". ").slice(0, 2000);
}

export async function backfillEmbeddings(
  db: ReturnType<typeof createAdminClient> = createAdminClient(),
) {
  // Step 1: Backfill READMEs for repos that don't have them yet
  await backfillReadmeExcerpts(db);

  // Step 2: Embed repos that have no embedding yet (limit 50/run)
  const { data: unembedded } = await db
    .from("repos")
    .select("id, full_name, description, readme_excerpt, topics, language")
    .is("embedding", null)
    .gte("stars", 200)
    .order("stars", { ascending: false })
    .limit(50);

  if (!unembedded?.length) return 0;

  console.log(`Embedding ${unembedded.length} repos`);

  const texts = unembedded.map(buildEmbeddingText);
  const vectors = await embedTexts(texts);

  for (let i = 0; i < unembedded.length; i++) {
    if (vectors[i]?.length) {
      // Supabase pgvector accepts array format for vector columns
      const vectorStr = `[${vectors[i].join(",")}]`;
      await db
        .from("repos")
        .update({ embedding: vectorStr } as Record<string, unknown>)
        .eq("id", unembedded[i].id);
    }
  }

  console.log(`Embedded ${unembedded.length} repos`);
  return unembedded.length;
}
