export interface Repo {
  id: number;
  github_id: number;
  full_name: string;
  description: string | null;
  language: string | null;
  topics: string[];
  stars: number;
  forks: number;
  open_issues: number;
  created_at: string;
  pushed_at: string;
  homepage: string | null;
  owner_avatar: string;
  first_seen_at: string;
  updated_at: string;
}

export interface RepoSnapshot {
  id: number;
  repo_id: number;
  stars: number;
  forks: number;
  open_issues: number;
  captured_at: string;
}

export interface TrendingScore {
  id: number;
  repo_id: number;
  period: "daily" | "weekly" | "monthly";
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
  scored_at: string;
}

export interface AgentPost {
  id: number;
  repo_id: number;
  title: string;
  summary: string;
  why_trending: string | null;
  target_audience: string;
  diagram: string | null;
  key_insight: string | null;
  category: string;
  signal: string | null;
  period: "daily" | "weekly" | "monthly";
  generated_at: string;
  model_used: string;
  pipeline_run_id: number | null;
}

export interface PipelineRun {
  id: number;
  started_at: string;
  finished_at: string | null;
  status: "running" | "completed" | "failed";
  repos_fetched: number;
  repos_scored: number;
  posts_generated: number;
  error: string | null;
}

export interface FeedItem {
  post_id: number;
  repo_id: number;
  full_name: string;
  description: string | null;
  language: string | null;
  topics: string[];
  stars: number;
  forks: number;
  owner_avatar: string;
  homepage: string | null;
  pushed_at: string;
  title: string;
  summary: string;
  target_audience: string;
  category: string;
  signal: string | null;
  period: string;
  generated_at: string;
  repo_created_at: string;
  star_velocity: number;
  score: number;
  star_acceleration_z: number;
  has_post?: boolean;
  relevance_reason?: string;
  relevance_score?: number;
}

export interface RepoSearchItem {
  repo_id: number;
  full_name: string;
  description: string | null;
  language: string | null;
  topics: string[];
  stars: number;
  forks: number;
  owner_avatar: string;
  homepage: string | null;
  pushed_at: string;
  created_at: string;
  title: string;
  summary: string;
  star_velocity: number;
  score: number;
  star_acceleration_z: number;
  signal: string | null;
  has_post: boolean;
  post_id: number | null;
  search_rank: number;
}
