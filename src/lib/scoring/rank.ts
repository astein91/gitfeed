import { createAdminClient } from "@/lib/supabase/admin";
import {
  computeStarAcceleration,
  computePopulationStats,
  computeDecay,
} from "@/lib/scoring/acceleration";

export async function scoreAllRepos(): Promise<number> {
  const db = createAdminClient();

  // Batch 1: all repos with at least 200 stars
  const { data: repos, error } = await db
    .from("repos")
    .select("*")
    .gte("stars", 200);
  if (error) throw error;
  if (!repos?.length) return 0;

  // Batch 2: all snapshots from last 14 days (one query, not N+1)
  const fourteenDaysAgo = new Date(
    Date.now() - 14 * 86_400_000,
  ).toISOString();
  const { data: allSnapshots } = await db
    .from("repo_snapshots")
    .select("repo_id, stars, captured_at")
    .gte("captured_at", fourteenDaysAgo)
    .order("captured_at", { ascending: true });

  // Group snapshots by repo_id
  const snapshotsByRepo = new Map<
    number,
    { stars: number; captured_at: string }[]
  >();
  if (allSnapshots) {
    for (const s of allSnapshots) {
      const arr = snapshotsByRepo.get(s.repo_id);
      if (arr) arr.push(s);
      else snapshotsByRepo.set(s.repo_id, [s]);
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
  return scored.length;
}
