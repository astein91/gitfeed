import { fetchRepo } from "@/lib/github/client";
import type { GitHubSearchResult } from "@/types/pipeline";

const HN_ALGOLIA_API = "https://hn.algolia.com/api/v1";

const GITHUB_REPO_RE = /github\.com\/([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)/;

interface HNHit {
  objectID: string;
  title: string;
  url: string | null;
  points: number;
  num_comments: number;
  created_at: string;
}

interface HNSearchResponse {
  hits: HNHit[];
}

export interface HNDiscoveryResult {
  repo: GitHubSearchResult;
  hn: {
    objectID: string;
    title: string;
    url: string;
    points: number;
    comments: number;
    mentioned_at: string;
  };
}

export async function discoverFromHackerNews(): Promise<HNDiscoveryResult[]> {
  const res = await fetch(
    `${HN_ALGOLIA_API}/search_by_date?query=github.com&tags=story&numericFilters=points>5&hitsPerPage=200`,
    { next: { revalidate: 0 } },
  );

  if (!res.ok) {
    throw new Error(`HN Algolia API ${res.status}: ${await res.text()}`);
  }

  const data: HNSearchResponse = await res.json();

  // Extract GitHub repo URLs from stories
  const seen = new Set<string>();
  const results: HNDiscoveryResult[] = [];

  for (const hit of data.hits) {
    if (!hit.url) continue;

    const match = hit.url.match(GITHUB_REPO_RE);
    if (!match) continue;

    // Clean up the full_name (remove trailing .git, etc.)
    const fullName = match[1].replace(/\.git$/, "");

    // Deduplicate by repo name
    if (seen.has(fullName.toLowerCase())) continue;
    seen.add(fullName.toLowerCase());

    try {
      const repo = await fetchRepo(fullName);
      results.push({
        repo,
        hn: {
          objectID: hit.objectID,
          title: hit.title,
          url: hit.url,
          points: hit.points,
          comments: hit.num_comments,
          mentioned_at: hit.created_at,
        },
      });
    } catch {
      console.warn(`Failed to fetch HN-linked repo ${fullName}`);
    }
  }

  console.log(`HN: discovered ${results.length} repos from ${data.hits.length} stories`);
  return results;
}
