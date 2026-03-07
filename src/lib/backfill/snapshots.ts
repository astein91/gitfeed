import { getBigQueryClient } from "@/lib/bigquery/client";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAll } from "@/lib/supabase/fetch-all";

interface DailyEvents {
  repo_name: string;
  event_date: string;
  stars: number;
  forks: number;
  issues: number;
}

interface BackfillResult {
  repos_processed: number;
  snapshots_created: number;
}

/**
 * Query GH Archive for daily WatchEvent/ForkEvent/IssuesEvent counts
 * for specific repos. Uses UNION ALL across explicit table references
 * to avoid the wildcard view issue. Filters by repo name in SQL.
 * Batches into groups of 7 days to keep query size reasonable.
 */
async function queryGHArchiveEvents(
  dates: string[],
  repoNames: string[],
): Promise<DailyEvents[]> {
  const bq = getBigQueryClient();
  const allRows: DailyEvents[] = [];

  // Batch dates into groups of 7 to avoid overly large queries
  for (let i = 0; i < dates.length; i += 7) {
    const batch = dates.slice(i, i + 7);

    const unions = batch
      .map((d) => {
        const suffix = d.replace(/-/g, "");
        return `SELECT repo.name AS repo_name, '${d}' AS event_date,
      COUNTIF(type = 'WatchEvent') AS stars,
      COUNTIF(type = 'ForkEvent') AS forks,
      COUNTIF(type = 'IssuesEvent') AS issues
    FROM \`githubarchive.day.${suffix}\`
    WHERE type IN ('WatchEvent', 'ForkEvent', 'IssuesEvent')
      AND repo.name IN UNNEST(@repo_names)
    GROUP BY repo_name`;
      })
      .join("\nUNION ALL\n");

    const query = `${unions}\nORDER BY repo_name, event_date`;

    console.log(
      `Backfill: querying GH Archive batch ${i / 7 + 1} (${batch[0]} to ${batch[batch.length - 1]})...`,
    );
    const [rows] = await bq.query({
      query,
      location: "US",
      params: { repo_names: repoNames },
    });
    console.log(`Backfill: got ${rows.length} repo-day rows`);
    allRows.push(...(rows as DailyEvents[]));
  }

  return allRows;
}

/**
 * Backfill 14 days of synthetic repo_snapshots using GH Archive event data.
 *
 * For each repo, we know the current star/fork/issue count. GH Archive tells us
 * how many events happened each day. We work backward:
 *   stars_on_day_N = current_stars - sum(stars_gained_after_day_N)
 *
 * Idempotent: skips any repo+date combo that already has a snapshot.
 */
export async function backfillSnapshots(): Promise<BackfillResult> {
  const supabase = createAdminClient();

  // 1. Fetch all repos with stars >= 200 (paginated)
  const repos = await fetchAll(
    supabase
      .from("repos")
      .select("id, full_name, stars, forks, open_issues")
      .gte("stars", 200),
  );

  if (repos.length === 0) {
    return { repos_processed: 0, snapshots_created: 0 };
  }

  console.log(`Backfill: ${repos.length} repos with >= 200 stars`);

  // Build lookup: full_name -> repo
  const repoByName = new Map(repos.map((r) => [r.full_name, r]));

  // 2. Determine date range: 14 days ago through yesterday
  const now = new Date();
  const endDate = new Date(now);
  endDate.setUTCDate(endDate.getUTCDate() - 1);
  const startDate = new Date(now);
  startDate.setUTCDate(startDate.getUTCDate() - 14);

  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const startStr = fmt(startDate);
  const endStr = fmt(endDate);

  // Generate all dates in range
  const dates: string[] = [];
  const cursor = new Date(startDate);
  while (cursor <= endDate) {
    dates.push(fmt(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  // 3. Query GH Archive events (filtered to our repo names)
  const repoNames = repos.map((r) => r.full_name);
  const events = await queryGHArchiveEvents(dates, repoNames);

  // Build map: full_name -> date -> { stars, forks, issues }
  const eventMap = new Map<string, Map<string, { stars: number; forks: number; issues: number }>>();
  for (const row of events) {
    if (!repoByName.has(row.repo_name)) continue;
    const dateVal = row.event_date;

    if (!eventMap.has(row.repo_name)) {
      eventMap.set(row.repo_name, new Map());
    }
    eventMap.get(row.repo_name)!.set(dateVal, {
      stars: row.stars,
      forks: row.forks,
      issues: row.issues,
    });
  }

  console.log(`Backfill: ${eventMap.size} of ${repos.length} repos matched in GH Archive`);

  // 4. Query existing snapshots in window for dedup
  const windowStart = `${startStr}T00:00:00Z`;
  const windowEnd = `${endStr}T23:59:59Z`;

  const existing = await fetchAll(
    supabase
      .from("repo_snapshots")
      .select("repo_id, captured_at")
      .gte("captured_at", windowStart)
      .lte("captured_at", windowEnd),
  );

  const existingSet = new Set(
    (existing ?? []).map((s) => {
      const date = new Date(s.captured_at).toISOString().slice(0, 10);
      return `${s.repo_id}_${date}`;
    }),
  );

  console.log(`Backfill: ${existingSet.size} existing snapshots in window`);

  // 5. Compute synthetic snapshots
  const inserts: {
    repo_id: number;
    stars: number;
    forks: number;
    open_issues: number;
    captured_at: string;
  }[] = [];

  for (const repo of repos) {
    const repoEvents = eventMap.get(repo.full_name);

    // Cumulative events from each date to end (working backward)
    // cumAfter[date] = total events that happened AFTER this date
    let cumStars = 0;
    let cumForks = 0;
    let cumIssues = 0;

    // Process dates in reverse to build cumulative sums
    const cumAfterDate = new Map<string, { stars: number; forks: number; issues: number }>();

    for (let i = dates.length - 1; i >= 0; i--) {
      // cumAfter for this date is the sum of events on all LATER dates
      cumAfterDate.set(dates[i], {
        stars: cumStars,
        forks: cumForks,
        issues: cumIssues,
      });

      // Add this date's events to the running sum
      const dayEvents = repoEvents?.get(dates[i]);
      if (dayEvents) {
        cumStars += dayEvents.stars;
        cumForks += dayEvents.forks;
        cumIssues += dayEvents.issues;
      }
    }

    for (const date of dates) {
      const key = `${repo.id}_${date}`;
      if (existingSet.has(key)) continue;

      const cum = cumAfterDate.get(date)!;

      inserts.push({
        repo_id: repo.id,
        stars: Math.max(0, repo.stars - cum.stars),
        forks: Math.max(0, repo.forks - cum.forks),
        open_issues: Math.max(0, repo.open_issues - cum.issues),
        captured_at: `${date}T12:00:00Z`,
      });
    }
  }

  console.log(`Backfill: inserting ${inserts.length} synthetic snapshots`);

  // 6. Batch insert in chunks of 100
  let created = 0;
  for (let i = 0; i < inserts.length; i += 100) {
    const chunk = inserts.slice(i, i + 100);
    const { error: insertErr } = await supabase
      .from("repo_snapshots")
      .insert(chunk);

    if (insertErr) {
      console.error(`Backfill: insert error at chunk ${i}:`, insertErr);
      throw insertErr;
    }
    created += chunk.length;
  }

  console.log(`Backfill: done. ${repos.length} repos, ${created} snapshots created`);

  return {
    repos_processed: repos.length,
    snapshots_created: created,
  };
}
