import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "GitFeed — Trending GitHub Repos, Explained by AI";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OGImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#0D1117",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        {/* Logo: brackets + trend line */}
        <svg
          width="180"
          height="180"
          viewBox="0 0 64 64"
          xmlns="http://www.w3.org/2000/svg"
        >
          <polyline
            points="22,14 10,32 22,50"
            stroke="#FFFFFF"
            strokeWidth="5"
            strokeLinecap="round"
            fill="none"
          />
          <polyline
            points="42,14 54,32 42,50"
            stroke="#FFFFFF"
            strokeWidth="5"
            strokeLinecap="round"
            fill="none"
          />
          <polyline
            points="24,40 30,30 36,36 42,24"
            stroke="#39FF14"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </svg>

        {/* Title */}
        <div
          style={{
            display: "flex",
            marginTop: 32,
            fontSize: 64,
            fontWeight: 800,
            letterSpacing: "-0.02em",
          }}
        >
          <span style={{ color: "#34D399" }}>Git</span>
          <span style={{ color: "#FFFFFF" }}>Feed</span>
        </div>

        {/* Tagline */}
        <div
          style={{
            marginTop: 16,
            fontSize: 28,
            color: "#9CA3AF",
            letterSpacing: "-0.01em",
          }}
        >
          Trending GitHub Repos, Explained by AI
        </div>
      </div>
    ),
    { ...size }
  );
}
