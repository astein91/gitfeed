export interface ProjectContext {
  name: string;
  description: string;
  goals: string[];
}

export interface DevContextPayload {
  projects: ProjectContext[];
  interests?: string;
  raw_context?: Record<string, unknown>;
  label?: string;
}

export interface UserContext {
  id: number;
  user_id: string;
  label: string;
  projects: ProjectContext[];
  interests: string | null;
  raw_context: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface SearchQuery {
  query: string;
  intent: string;
}

export interface RankedResult {
  post_id: number;
  relevance_reason: string;
  relevance_score: number;
}

export interface PersonalizedFeedItem {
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
  multi_signal_bonus: number;
  social_heat: number;
  relevance_reason: string;
  relevance_score: number;
}
