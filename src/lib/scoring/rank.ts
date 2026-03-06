import { createAdminClient } from "@/lib/supabase/admin";
import {
  computeAccelerationZScore,
  computeMultiSignalBonus,
  computeSocialHeat,
  computeSizeDiscount,
  computeNovelty,
  computeCommitFreshness,
} from "@/lib/scoring/acceleration";

export async function scoreAllRepos(): Promise<number> {
  const db = createAdminClient();

  // Batch 1: all repos with at least 100 stars (filter out bot noise)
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
    .select("repo_id, stars, forks, open_issues, captured_at")
    .gte("captured_at", fourteenDaysAgo)
    .order("captured_at", { ascending: true });

  // Group snapshots by repo_id
  const snapshotsByRepo = new Map<
    number,
    { stars: number; forks: number; open_issues: number; captured_at: string }[]
  >();
  if (allSnapshots) {
    for (const s of allSnapshots) {
      const arr = snapshotsByRepo.get(s.repo_id);
      if (arr) arr.push(s);
      else snapshotsByRepo.set(s.repo_id, [s]);
    }
  }

  // Batch 3: social mentions from last 72h (one query)
  const threeDaysAgo = new Date(Date.now() - 72 * 3_600_000).toISOString();
  const { data: recentMentions } = await db
    .from("social_mentions")
    .select("repo_id, points, comments, mentioned_at")
    .gte("mentioned_at", threeDaysAgo);

  // Group mentions by repo_id
  const mentionsByRepo = new Map<
    number,
    { points: number; comments: number; mentioned_at: string }[]
  >();
  if (recentMentions) {
    for (const m of recentMentions) {
      const arr = mentionsByRepo.get(m.repo_id);
      if (arr) arr.push(m);
      else mentionsByRepo.set(m.repo_id, [m]);
    }
  }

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
    const mentions = mentionsByRepo.get(repo.id) || [];

    // Acceleration z-scores
    const starZ = computeAccelerationZScore(snapshots, "stars");
    const forkZ = computeAccelerationZScore(snapshots, "forks");
    const issueZ = computeAccelerationZScore(snapshots, "open_issues");

    // Social heat (time-decayed cross-platform)
    const socialHeat = computeSocialHeat(mentions);

    // Multi-signal bonus
    const multiSignal = computeMultiSignalBonus(starZ, forkZ, issueZ, socialHeat);

    // Size discount
    const sizeDiscount = computeSizeDiscount(repo.stars);

    // Novelty (3-day decay)
    const novelty = computeNovelty(repo.first_seen_at);

    // Commit freshness (48h decay)
    const freshness = computeCommitFreshness(
      repo.pushed_at || repo.created_at,
    );

    // Raw star/fork velocity from latest 2 snapshots (kept for backward compat)
    let starVelocity = 0;
    let forkVelocity = 0;
    if (snapshots.length >= 2) {
      const curr = snapshots[snapshots.length - 1];
      const prev = snapshots[snapshots.length - 2];
      const dt =
        (new Date(curr.captured_at).getTime() -
          new Date(prev.captured_at).getTime()) /
        3_600_000;
      if (dt > 0) {
        starVelocity = (curr.stars - prev.stars) / dt;
        forkVelocity = (curr.forks - prev.forks) / dt;
      }
    }

    // Weighted score
    const score =
      0.30 * starZ +
      0.10 * forkZ +
      0.08 * issueZ +
      0.15 * multiSignal +
      0.12 * socialHeat +
      0.10 * novelty +
      0.05 * freshness +
      0.10 * sizeDiscount;

    scored.push({
      repo_id: repo.id,
      period: "daily",
      score,
      star_velocity: starVelocity,
      fork_velocity: forkVelocity,
      star_acceleration_z: starZ,
      fork_acceleration_z: forkZ,
      issue_acceleration_z: issueZ,
      multi_signal_bonus: multiSignal,
      social_heat: socialHeat,
      novelty_factor: novelty,
      commit_freshness: freshness,
      size_discount: sizeDiscount,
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
