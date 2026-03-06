export interface GitHubSearchResult {
  id: number;
  full_name: string;
  description: string | null;
  language: string | null;
  topics: string[];
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
  created_at: string;
  pushed_at: string;
  homepage: string | null;
  owner: {
    avatar_url: string;
  };
}

export interface GitHubSearchResponse {
  total_count: number;
  items: GitHubSearchResult[];
}

export interface GeneratedPost {
  title: string;
  summary: string;
  target_audience: string;
  category: string;
}

export interface DiscoveredRepo {
  full_name: string;
  source: "gharchive" | "hackernews" | "awesome_list" | "github_search" | "session_profile";
  metadata?: Record<string, unknown>;
}

export interface PipelineStageResult {
  success: boolean;
  count: number;
  error?: string;
}
