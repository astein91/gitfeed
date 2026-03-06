import { ImageResponse } from "next/og";
import { createServerClient } from "@/lib/supabase/server";

export const runtime = "edge";
export const alt = "GitFeed Post";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const SIGNAL_LABELS: Record<string, { emoji: string; label: string }> = {
  just_launched: { emoji: "\u{1F680}", label: "Just Launched" },
  breakout: { emoji: "\u{1F4C8}", label: "Breakout" },
  hidden_gem: { emoji: "\u{1F48E}", label: "Hidden Gem" },
  surging: { emoji: "\u{1F525}", label: "Surging" },
};

function formatStars(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
}

export default async function OGImage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const db = createServerClient();

  const { data: item } = await db
    .from("feed_view")
    .select("*")
    .eq("post_id", parseInt(id))
    .single();

  if (!item) {
    return new ImageResponse(
      (
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "#0D1117",
            color: "#9CA3AF",
            fontSize: 32,
            fontFamily: "system-ui, sans-serif",
          }}
        >
          Post not found
        </div>
      ),
      { ...size }
    );
  }

  const signal = item.signal ? SIGNAL_LABELS[item.signal] : null;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          backgroundColor: "#0D1117",
          fontFamily: "system-ui, sans-serif",
          padding: 60,
        }}
      >
        {/* Top: GitFeed branding */}
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <svg
            width="36"
            height="36"
            viewBox="0 0 64 64"
            xmlns="http://www.w3.org/2000/svg"
          >
            <polyline
              points="22,14 10,32 22,50"
              stroke="#FFFFFF"
              strokeWidth="6"
              strokeLinecap="round"
              fill="none"
            />
            <polyline
              points="42,14 54,32 42,50"
              stroke="#FFFFFF"
              strokeWidth="6"
              strokeLinecap="round"
              fill="none"
            />
            <polyline
              points="24,40 30,30 36,36 42,24"
              stroke="#39FF14"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </svg>
          <span style={{ fontSize: 24, fontWeight: 700 }}>
            <span style={{ color: "#34D399" }}>Git</span>
            <span style={{ color: "#FFFFFF" }}>Feed</span>
          </span>
        </div>

        {/* Middle: Post title + repo name */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            justifyContent: "center",
            gap: 16,
          }}
        >
          <div
            style={{
              display: "flex",
              fontSize: 48,
              fontWeight: 800,
              color: "#F4F4F5",
              lineHeight: 1.15,
              letterSpacing: "-0.02em",
              maxWidth: 1000,
            }}
          >
            {item.title.length > 70
              ? item.title.slice(0, 67) + "..."
              : item.title}
          </div>

          <div
            style={{
              display: "flex",
              fontSize: 26,
              color: "#71717A",
            }}
          >
            {item.full_name}
          </div>
        </div>

        {/* Bottom: stats row */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 32,
            fontSize: 22,
            color: "#A1A1AA",
          }}
        >
          {signal && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                color: "#F4F4F5",
                backgroundColor: "#27272A",
                padding: "6px 16px",
                borderRadius: 999,
                fontSize: 20,
                fontWeight: 600,
              }}
            >
              {signal.emoji} {signal.label}
            </div>
          )}

          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ color: "#FBBF24" }}>★</span>{" "}
            {formatStars(item.stars)}
          </div>

          {item.star_velocity > 0 && (
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ color: "#34D399" }}>▲</span>{" "}
              {formatStars(item.star_velocity)}/day
            </div>
          )}

          {item.language && (
            <div style={{ display: "flex" }}>{item.language}</div>
          )}

          {item.category && item.category !== "Other" && (
            <div style={{ display: "flex" }}>{item.category}</div>
          )}
        </div>
      </div>
    ),
    { ...size }
  );
}
