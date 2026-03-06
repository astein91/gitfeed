import type { RepoSnapshot } from "@/types/database";

/**
 * Compute z-score of the latest velocity against historical velocities.
 * Uses last 14 days of snapshots sorted ascending by captured_at.
 *
 * Cold start (< 3 snapshots): fallback to min(velocity / 20, 1) * 0.5
 */
export function computeAccelerationZScore(
  snapshots: Pick<RepoSnapshot, "stars" | "forks" | "open_issues" | "captured_at">[],
  field: "stars" | "forks" | "open_issues",
): number {
  if (snapshots.length < 2) return 0;

  // Compute velocities between consecutive snapshot pairs (units/hour)
  const velocities: number[] = [];
  for (let i = 1; i < snapshots.length; i++) {
    const dt =
      (new Date(snapshots[i].captured_at).getTime() -
        new Date(snapshots[i - 1].captured_at).getTime()) /
      3_600_000;
    if (dt <= 0) continue;
    velocities.push((snapshots[i][field] - snapshots[i - 1][field]) / dt);
  }

  if (velocities.length === 0) return 0;

  // Cold start: not enough history for meaningful z-score
  if (velocities.length < 3) {
    const latest = velocities[velocities.length - 1];
    return Math.min(Math.max(latest, 0) / 20, 1) * 0.5;
  }

  const latest = velocities[velocities.length - 1];
  const mean = velocities.reduce((s, v) => s + v, 0) / velocities.length;
  const variance =
    velocities.reduce((s, v) => s + (v - mean) ** 2, 0) / velocities.length;
  const stddev = Math.sqrt(variance);

  if (stddev === 0) return latest > 0 ? 0.5 : 0;

  const z = (latest - mean) / stddev;
  // Clamp to [0, 1] for scoring
  return Math.max(0, Math.min(z / 4, 1));
}

/**
 * Multi-signal bonus: rewards repos where 2+ independent signals fire together.
 * Counts how many of [starZ, forkZ, issueZ, socialHeat] exceed 0.15.
 * 2 active = 0.4, 3 = 0.7, 4 = 1.0, scaled by geometric mean of active values.
 */
export function computeMultiSignalBonus(
  starZ: number,
  forkZ: number,
  issueZ: number,
  socialHeat: number,
): number {
  const signals = [starZ, forkZ, issueZ, socialHeat];
  const active = signals.filter((s) => s > 0.15);
  const count = active.length;

  if (count < 2) return 0;

  const baseBonus = count === 2 ? 0.4 : count === 3 ? 0.7 : 1.0;
  const geoMean = Math.pow(
    active.reduce((p, v) => p * v, 1),
    1 / count,
  );

  return baseBonus * Math.min(geoMean / 0.5, 1);
}

/**
 * Time-decayed social heat across all platforms.
 * Uses 24h half-life. engagement = points + comments * 2, normalized to 500.
 */
export function computeSocialHeat(
  mentions: {
    points: number;
    comments: number;
    mentioned_at: string;
  }[],
): number {
  if (mentions.length === 0) return 0;

  const halfLife = 24 * 3_600_000; // 24 hours
  const now = Date.now();
  let total = 0;

  for (const m of mentions) {
    const engagement = m.points + m.comments * 2;
    const age = now - new Date(m.mentioned_at).getTime();
    const decay = Math.pow(0.5, age / halfLife);
    total += engagement * decay;
  }

  return Math.min(total / 500, 1);
}

/**
 * Size discount: inverse log penalty for large repos.
 * 100 stars → 0.6, 1000 → 0.4, 100K → 0
 */
export function computeSizeDiscount(stars: number): number {
  if (stars <= 1) return 1;
  return Math.max(0, 1 - Math.log10(stars) / 5);
}

/**
 * Novelty: 3-day decay for new-to-us repos.
 */
export function computeNovelty(firstSeenAt: string): number {
  const hours = (Date.now() - new Date(firstSeenAt).getTime()) / 3_600_000;
  return Math.max(0, 1 - hours / (3 * 24));
}

/**
 * Commit freshness: pushed in last 48h = 1, decays to 0.
 */
export function computeCommitFreshness(pushedAt: string): number {
  const hours =
    (Date.now() - new Date(pushedAt).getTime()) / 3_600_000;
  return Math.max(0, 1 - hours / 48);
}
