import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { discoverFromReddit } from "@/lib/discovery/reddit";
import { upsertDiscoveredRepo } from "@/lib/discovery/upsert";

export const maxDuration = 120;

export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = createAdminClient();

  try {
    const results = await discoverFromReddit();

    let upserted = 0;
    for (const { repo, reddit } of results) {
      const repoId = await upsertDiscoveredRepo(db, repo, "reddit", {
        reddit_id: reddit.id,
        reddit_title: reddit.title,
        reddit_subreddit: reddit.subreddit,
        reddit_points: reddit.points,
      });

      if (repoId !== null) {
        upserted++;

        // Insert social mention
        await db
          .from("social_mentions")
          .upsert(
            {
              repo_id: repoId,
              platform: "reddit",
              external_id: reddit.id,
              title: reddit.title,
              url: reddit.url,
              points: reddit.points,
              comments: reddit.comments,
              mentioned_at: reddit.mentioned_at,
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
    console.error("Reddit discovery error:", error);
    return NextResponse.json(
      { error: String(error) },
      { status: 500 },
    );
  }
}
