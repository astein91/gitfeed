import { createAdminClient } from "@/lib/supabase/admin";
import { embedText } from "@/lib/ai/embeddings";
import type { RepoSearchItem } from "@/types/database";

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

export async function searchRepos(
  query: string,
  maxResults: number = 30,
): Promise<RepoSearchItem[]> {
  const db = createAdminClient();
  const { data, error } = await db.rpc("search_repos", {
    search_query: query,
    max_results: maxResults,
  });

  if (error) {
    console.error(`search_repos failed for "${query}":`, error.message);
    return [];
  }

  return (data as RepoSearchItem[]) || [];
}

export async function searchReposSemantic(
  query: string,
  maxResults: number = 20,
): Promise<RepoSearchItem[]> {
  const vector = await embedText(query);
  if (!vector.length) {
    console.error("searchReposSemantic: empty embedding for query:", query);
    return [];
  }

  const db = createAdminClient();
  const vectorStr = `[${vector.join(",")}]`;
  const { data, error } = await db.rpc("search_repos_semantic", {
    query_embedding: vectorStr,
    max_results: maxResults,
  });

  if (error) {
    console.error(`search_repos_semantic failed for "${query}":`, error.message);
    return [];
  }

  // Map similarity → search_rank for consistent RepoSearchItem shape
  return ((data as (Omit<RepoSearchItem, "search_rank"> & { similarity: number })[]) || []).map(
    (r) => ({
      ...r,
      search_rank: r.similarity,
    }),
  );
}
