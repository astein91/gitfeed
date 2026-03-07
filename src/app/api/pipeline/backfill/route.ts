import { NextResponse } from "next/server";
import { backfillSnapshots } from "@/lib/backfill/snapshots";

export const maxDuration = 300;

export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await backfillSnapshots();

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    console.error("Backfill error:", error);
    return NextResponse.json(
      { error: String(error) },
      { status: 500 },
    );
  }
}
