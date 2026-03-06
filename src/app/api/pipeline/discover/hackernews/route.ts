import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { discoverFromHackerNews } from "@/lib/discovery/hackernews";
import { upsertDiscoveredRepo } from "@/lib/discovery/upsert";

export const maxDuration = 120;

export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = createAdminClient();

  try {
    const results = await discoverFromHackerNews();

    let upserted = 0;
    for (const { repo, hn } of results) {
      const repoId = await upsertDiscoveredRepo(db, repo, "hackernews", {
        hn_id: hn.objectID,
        hn_title: hn.title,
        hn_points: hn.points,
      });

      if (repoId !== null) {
        upserted++;

        // Insert social mention
        await db
          .from("social_mentions")
          .upsert(
            {
              repo_id: repoId,
              platform: "hackernews",
              external_id: hn.objectID,
              title: hn.title,
              url: hn.url,
              points: hn.points,
              comments: hn.comments,
              mentioned_at: hn.mentioned_at,
            },
            { onConflict: "platform,external_id" },
          );
      }
    }

    return NextResponse.json({
      success: true,
      discovered: results.length,
      upserted,
    });
  } catch (error) {
    console.error("HN discovery error:", error);
    return NextResponse.json(
      { error: String(error) },
      { status: 500 },
    );
  }
}
