import { NextResponse } from "next/server";
import { scoreAllRepos } from "@/lib/scoring/rank";

export const maxDuration = 60;

export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const scoredCount = await scoreAllRepos();

    return NextResponse.json({
      success: true,
      repos_scored: scoredCount,
    });
  } catch (error) {
    console.error("Score pipeline error:", error);
    return NextResponse.json(
      { error: String(error) },
      { status: 500 },
    );
  }
}
