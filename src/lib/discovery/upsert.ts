import type { SupabaseClient } from "@supabase/supabase-js";
import type { GitHubSearchResult } from "@/types/pipeline";

export async function upsertDiscoveredRepo(
  db: SupabaseClient,
  repo: GitHubSearchResult,
  source: string,
  metadata?: Record<string, unknown>,
): Promise<number | null> {
  // Upsert repo
  const { data: upserted, error: upsertError } = await db
    .from("repos")
    .upsert(
      {
        github_id: repo.id,
        full_name: repo.full_name,
        description: repo.description,
        language: repo.language,
        topics: repo.topics || [],
        stars: repo.stargazers_count,
        forks: repo.forks_count,
        open_issues: repo.open_issues_count,
        created_at: repo.created_at,
        pushed_at: repo.pushed_at,
        homepage: repo.homepage,
        owner_avatar: repo.owner.avatar_url,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "github_id" },
    )
    .select("id")
    .single();

  if (upsertError) {
    console.error(`Failed to upsert ${repo.full_name}:`, upsertError);
    return null;
  }

  // One snapshot per repo per day: update if exists today, insert otherwise
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);
  const todayEnd = new Date();
  todayEnd.setUTCHours(23, 59, 59, 999);

  const { data: existingSnap } = await db
    .from("repo_snapshots")
    .select("id")
    .eq("repo_id", upserted.id)
    .gte("captured_at", todayStart.toISOString())
    .lte("captured_at", todayEnd.toISOString())
    .limit(1)
    .maybeSingle();

  if (existingSnap) {
    await db
      .from("repo_snapshots")
      .update({
        stars: repo.stargazers_count,
        forks: repo.forks_count,
        open_issues: repo.open_issues_count,
      })
      .eq("id", existingSnap.id);
  } else {
    await db.from("repo_snapshots").insert({
      repo_id: upserted.id,
      stars: repo.stargazers_count,
      forks: repo.forks_count,
      open_issues: repo.open_issues_count,
    });
  }

  // Upsert into repo_sources
  await db
    .from("repo_sources")
    .upsert(
      {
        repo_id: upserted.id,
        source,
        metadata: metadata || {},
        discovered_at: new Date().toISOString(),
      },
      { onConflict: "repo_id,source" },
    );

  return upserted.id;
}
