import { fetchRepo } from "@/lib/github/client";
import type { GitHubSearchResult } from "@/types/pipeline";

const GITHUB_REPO_RE = /github\.com\/([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+)/;

const SUBREDDITS = [
  "programming",
  "opensource",
  "golang",
  "rust",
  "python",
  "javascript",
  "typescript",
  "webdev",
  "devops",
  "machinelearning",
];

interface RedditPost {
  data: {
    id: string;
    title: string;
    url: string;
    score: number;
    num_comments: number;
    created_utc: number;
  };
}

interface RedditListing {
  data: {
    children: RedditPost[];
  };
}

export interface RedditDiscoveryResult {
  repo: GitHubSearchResult;
  reddit: {
    id: string;
    title: string;
    url: string;
    subreddit: string;
    points: number;
    comments: number;
    mentioned_at: string;
  };
}

export async function discoverFromReddit(): Promise<RedditDiscoveryResult[]> {
  const seen = new Set<string>();
  const results: RedditDiscoveryResult[] = [];

  for (const sub of SUBREDDITS) {
    try {
      const res = await fetch(
        `https://www.reddit.com/r/${sub}/new.json?limit=100`,
        {
          headers: { "User-Agent": "GitTrends/1.0 (discovery bot)" },
          next: { revalidate: 0 },
        },
      );

      if (!res.ok) {
        console.warn(`Reddit r/${sub}: ${res.status}`);
        continue;
      }

      const listing: RedditListing = await res.json();

      for (const post of listing.data.children) {
        const { url, score, id } = post.data;
        if (!url || score < 3) continue;

        const match = url.match(GITHUB_REPO_RE);
        if (!match) continue;

        const fullName = match[1].replace(/\.git$/, "");
        if (seen.has(fullName.toLowerCase())) continue;
        seen.add(fullName.toLowerCase());

        try {
          const repo = await fetchRepo(fullName);
          results.push({
            repo,
            reddit: {
              id,
              title: post.data.title,
              url,
              subreddit: sub,
              points: score,
              comments: post.data.num_comments,
              mentioned_at: new Date(
                post.data.created_utc * 1000,
              ).toISOString(),
            },
          });
        } catch {
          console.warn(`Failed to fetch Reddit-linked repo ${fullName}`);
        }
      }
    } catch (err) {
      console.warn(`Reddit r/${sub} fetch error:`, err);
    }
  }

  console.log(
    `Reddit: discovered ${results.length} repos from ${SUBREDDITS.length} subreddits`,
  );
  return results;
}
