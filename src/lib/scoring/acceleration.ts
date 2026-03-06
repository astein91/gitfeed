import type { RepoSnapshot } from "@/types/database";

type Snapshot = Pick<RepoSnapshot, "stars" | "captured_at">;

/**
 * Compute relative velocities (% growth per hour) between consecutive snapshots.
 * Uses (stars_gained / base_stars) / hours so that +10 stars on a 200-star repo
 * weighs more than +10 on a 50K-star repo.
 */
function relativeVelocities(snapshots: Snapshot[]): number[] {
  const velocities: number[] = [];
  for (let i = 1; i < snapshots.length; i++) {
    const dt =
      (new Date(snapshots[i].captured_at).getTime() -
        new Date(snapshots[i - 1].captured_at).getTime()) /
      3_600_000;
    if (dt <= 0) continue;
    const base = snapshots[i - 1].stars || 1; // avoid division by zero
    const gained = snapshots[i].stars - snapshots[i - 1].stars;
    velocities.push(gained / base / dt);
  }
  return velocities;
}

function zScore(values: number[]): { z: number; mean: number; stddev: number } {
  const latest = values[values.length - 1];
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  const variance =
    values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  const stddev = Math.sqrt(variance);

  if (stddev === 0) return { z: latest > 0 ? 2 : 0, mean, stddev };
  return { z: (latest - mean) / stddev, mean, stddev };
}

/**
 * Clamp a raw z-score to [0, 1] for scoring. z=4 maps to 1.0.
 */
function clampZ(z: number): number {
  return Math.max(0, Math.min(z / 4, 1));
}

export interface PopulationStats {
  mean: number;
  stddev: number;
}

/**
 * Compute star acceleration z-score using relative velocity (% growth/hr),
 * with confidence-weighted blend toward population stats for cold-start repos.
 *
 * - Relative velocity: (stars_gained / total_stars) / hours
 * - Population blend: c * self_z + (1-c) * population_z, where c = min(velocities / 7, 1)
 * - Cold start (< 2 snapshots): returns 0
 */
export function computeStarAcceleration(
  snapshots: Snapshot[],
  population: PopulationStats | null,
): number {
  if (snapshots.length < 2) return 0;

  const velocities = relativeVelocities(snapshots);
  if (velocities.length === 0) return 0;

  const latest = velocities[velocities.length - 1];
  const confidence = Math.min(velocities.length / 7, 1);

  // Self z-score (needs >= 3 velocities for meaningful stats)
  let selfZ = 0;
  if (velocities.length >= 3) {
    selfZ = clampZ(zScore(velocities).z);
  } else {
    // With 1-2 velocities, self z-score is unreliable — weight toward population
    selfZ = 0;
  }

  // Population z-score
  let popZ = 0;
  if (population && population.stddev > 0) {
    popZ = clampZ((latest - population.mean) / population.stddev);
  }

  return confidence * selfZ + (1 - confidence) * popZ;
}

/**
 * Compute population stats (mean, stddev) for relative velocities across all repos.
 * Called once per scoring run, result passed into each repo's computeStarAcceleration.
 */
export function computePopulationStats(
  allSnapshots: Map<number, Snapshot[]>,
): PopulationStats {
  const allVelocities: number[] = [];

  for (const snapshots of allSnapshots.values()) {
    const velocities = relativeVelocities(snapshots);
    if (velocities.length > 0) {
      allVelocities.push(velocities[velocities.length - 1]);
    }
  }

  if (allVelocities.length === 0) return { mean: 0, stddev: 0 };

  const mean =
    allVelocities.reduce((s, v) => s + v, 0) / allVelocities.length;
  const variance =
    allVelocities.reduce((s, v) => s + (v - mean) ** 2, 0) /
    allVelocities.length;

  return { mean, stddev: Math.sqrt(variance) };
}

/**
 * Exponential time decay with 48-hour half-life.
 * A repo whose latest snapshot is 48h old gets 0.5x, 96h gets 0.25x, etc.
 */
export function computeDecay(latestSnapshotAt: string): number {
  const hours =
    (Date.now() - new Date(latestSnapshotAt).getTime()) / 3_600_000;
  return Math.exp(-hours / (48 * Math.LN2));
}
