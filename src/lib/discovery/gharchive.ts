import { getBigQueryClient } from "@/lib/bigquery/client";
import { fetchRepo } from "@/lib/github/client";
import type { GitHubSearchResult } from "@/types/pipeline";

interface EventGainerRow {
  repo_name: string;
  stars: number;
  forks: number;
  issues: number;
}

export async function discoverFromGHArchive(): Promise<GitHubSearchResult[]> {
  const bq = getBigQueryClient();

  // Query yesterday's GH Archive data for repos with significant activity
  const yesterday = new Date(Date.now() - 86_400_000);
  const dateStr = yesterday.toISOString().slice(0, 10).replace(/-/g, "");

  const query = `
    SELECT
      repo.name AS repo_name,
      COUNTIF(type = 'WatchEvent') AS stars,
      COUNTIF(type = 'ForkEvent') AS forks,
      COUNTIF(type = 'IssuesEvent') AS issues
    FROM \`githubarchive.day.${dateStr}\`
    WHERE type IN ('WatchEvent', 'ForkEvent', 'IssuesEvent')
    GROUP BY repo.name
    HAVING stars > 10 OR forks > 5 OR issues > 10
    ORDER BY stars + forks * 2 + issues DESC
    LIMIT 500
  `;

  const [rows] = await bq.query({ query });
  const gainers = rows as EventGainerRow[];

  console.log(
    `GH Archive: found ${gainers.length} repos with significant activity yesterday`,
  );

  const results: GitHubSearchResult[] = [];

  for (const row of gainers) {
    try {
      const repo = await fetchRepo(row.repo_name);
      results.push(repo);
    } catch (err) {
      // Repo may have been deleted or renamed
      console.warn(`Failed to fetch ${row.repo_name}:`, err);
    }
  }

  console.log(`GH Archive: fetched metadata for ${results.length} repos`);
  return results;
}
