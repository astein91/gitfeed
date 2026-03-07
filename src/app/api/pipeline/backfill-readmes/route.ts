import { NextResponse } from "next/server";
import { backfillEmbeddings } from "@/lib/scoring/rank";

export const maxDuration = 300;

export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let totalFilled = 0;
  let rounds = 0;

  while (rounds < 20) {
    const filled = await backfillEmbeddings();
    if (!filled) break;
    totalFilled += filled;
    rounds++;
    console.log(`Round ${rounds}: embedded ${filled} repos (total: ${totalFilled})`);
  }

  return NextResponse.json({
    success: true,
    rounds,
    total_embedded: totalFilled,
  });
}
