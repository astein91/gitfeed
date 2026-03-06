import type { SignalType } from "@/lib/constants";

interface RepoSignalInput {
  stars: number;
  star_acceleration_z: number;
  multi_signal_bonus: number;
  created_at: string;
  first_seen_at: string;
}

export function computeSignal(repo: RepoSignalInput): SignalType | null {
  const now = Date.now();
  const createdAt = new Date(repo.created_at).getTime();
  const firstSeenAt = new Date(repo.first_seen_at).getTime();
  const ageMs = now - createdAt;
  const firstSeenAgeMs = now - firstSeenAt;

  const hours48 = 48 * 3_600_000;
  const days3 = 3 * 86_400_000;
  const days14 = 14 * 86_400_000;

  // Priority order — first match wins
  if (ageMs < hours48) {
    return "just_launched";
  }

  if (
    repo.stars < 1000 &&
    repo.star_acceleration_z > 0.5 &&
    firstSeenAgeMs < days3
  ) {
    return "hidden_gem";
  }

  if (repo.star_acceleration_z > 0.6 && repo.multi_signal_bonus > 0.3) {
    return "breakout";
  }

  if (
    repo.stars > 500 &&
    ageMs > days14 &&
    repo.star_acceleration_z > 0.4
  ) {
    return "surging";
  }

  return null;
}
