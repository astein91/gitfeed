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

  // Run all GitHub search queries in parallel
  const shuffled = [...TOP_LANGUAGES].sort(() => Math.random() - 0.5);
  const [q1, q2, q3, q4, q5, q6] = await Promise.all([
    searchRepos(`created:>${daysAgo(1)} stars:>5`, "stars", 30),
    searchRepos(`created:>${daysAgo(7)} stars:>50`, "stars", 30),
    searchRepos(`created:>${daysAgo(30)} stars:>200`, "stars", 30),
    searchRepos(`stars:>1000 pushed:>${daysAgo(2)}`, "stars", 20),
    searchRepos(`language:${shuffled[0]} created:>${daysAgo(7)} stars:>20`, "stars", 15),
    searchRepos(`language:${shuffled[1]} created:>${daysAgo(7)} stars:>20`, "stars", 15),
  ]);

  for (const q of [q1, q2, q3, q4, q5, q6]) {
    addUnique(q.items);
  }

  console.log(`Fetched ${results.length} unique trending repos`);
  return results;
}
