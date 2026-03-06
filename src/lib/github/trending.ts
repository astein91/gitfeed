import { searchRepos } from "./client";
import type { GitHubSearchResult } from "@/types/pipeline";

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().split("T")[0];
}

const TOP_LANGUAGES = [
  "typescript",
  "python",
  "rust",
  "go",
  "javascript",
  "java",
  "swift",
  "kotlin",
  "zig",
  "c++",
];

export async function fetchTrendingRepos(): Promise<GitHubSearchResult[]> {
  const seen = new Set<number>();
  const results: GitHubSearchResult[] = [];

  function addUnique(items: GitHubSearchResult[]) {
    for (const item of items) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        results.push(item);
      }
    }
  }

  // 1. Brand new repos (created last 24h, sorted by stars)
  const q1 = await searchRepos(
    `created:>${daysAgo(1)} stars:>5`,
    "stars",
    30,
  );
  addUnique(q1.items);

  // 2. New this week (created last 7d, 50+ stars)
  const q2 = await searchRepos(
    `created:>${daysAgo(7)} stars:>50`,
    "stars",
    30,
  );
  addUnique(q2.items);

  // 3. New this month (created last 30d, 200+ stars)
  const q3 = await searchRepos(
    `created:>${daysAgo(30)} stars:>200`,
    "stars",
    30,
  );
  addUnique(q3.items);

  // 4. Surging established repos (recently pushed, 1000+ stars)
  const q4 = await searchRepos(
    `stars:>1000 pushed:>${daysAgo(2)}`,
    "stars",
    20,
  );
  addUnique(q4.items);

  // 5. Language-specific: pick 2 random languages per run
  const shuffled = [...TOP_LANGUAGES].sort(() => Math.random() - 0.5);
  for (const lang of shuffled.slice(0, 2)) {
    const q = await searchRepos(
      `language:${lang} created:>${daysAgo(7)} stars:>20`,
      "stars",
      15,
    );
    addUnique(q.items);
  }

  console.log(`Fetched ${results.length} unique trending repos`);
  return results;
}
