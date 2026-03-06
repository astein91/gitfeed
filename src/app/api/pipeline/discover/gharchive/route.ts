import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { discoverFromGHArchive } from "@/lib/discovery/gharchive";
import { upsertDiscoveredRepo } from "@/lib/discovery/upsert";

export const maxDuration = 120;

export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = createAdminClient();

  try {
    const repos = await discoverFromGHArchive();

    let upserted = 0;
    for (const repo of repos) {
      const id = await upsertDiscoveredRepo(db, repo, "gharchive");
      if (id !== null) upserted++;
    }

    return NextResponse.json({
      success: true,
      discovered: repos.length,
      upserted,
    });
  } catch (error) {
    console.error("GH Archive discovery error:", error);
    return NextResponse.json(
      { error: String(error) },
      { status: 500 },
    );
  }
}
