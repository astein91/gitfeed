import { createAdminClient } from "@/lib/supabase/admin";

export interface FtsResult {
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
  period: string;
  generated_at: string;
  repo_created_at: string;
  star_velocity: number;
  score: number;
  star_acceleration_z: number;
  multi_signal_bonus: number;
  social_heat: number;
  search_rank: number;
}

export async function searchFeed(
  query: string,
  maxResults: number = 20,
): Promise<FtsResult[]> {
  const db = createAdminClient();
  const { data, error } = await db.rpc("search_feed", {
    search_query: query,
    max_results: maxResults,
  });

  if (error) {
    console.error(`FTS query failed for "${query}":`, error.message);
    return [];
  }

  return (data as FtsResult[]) || [];
}

export async function searchFeedMultiple(
  queries: string[],
  maxPerQuery: number = 15,
): Promise<FtsResult[]> {
  const results = await Promise.allSettled(
    queries.map((q) => searchFeed(q, maxPerQuery)),
  );

  const seen = new Set<number>();
  const deduped: FtsResult[] = [];

  for (const result of results) {
    if (result.status === "fulfilled") {
      for (const item of result.value) {
        if (!seen.has(item.post_id)) {
          seen.add(item.post_id);
          deduped.push(item);
        }
      }
    }
  }

  return deduped;
}
