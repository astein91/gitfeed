import Link from "next/link";
import type { FeedItem } from "@/types/database";
import { SIGNAL_BADGES, type SignalType } from "@/lib/constants";

interface PostCardProps {
  item: FeedItem;
}

function formatNumber(n: number): string {
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";
  return n.toString();
}

function formatVelocity(v: number, stars: number): string {
  // Cap velocity so displayed value never exceeds total stars
  const perWeek = Math.min(v * 24 * 7, stars);
  if (perWeek >= 1000) return "+" + formatNumber(perWeek) + "/wk";
  if (perWeek >= 1) return "+" + Math.round(perWeek) + "/wk";
  const perDay = Math.min(v * 24, stars);
  if (perDay >= 1) return "+" + Math.round(perDay) + "/day";
  return "";
}

export function PostCard({ item }: PostCardProps) {
  const repoUrl = `https://github.com/${item.full_name}`;
  const velocity = formatVelocity(item.star_velocity, item.stars);
  const badge = item.signal ? SIGNAL_BADGES[item.signal as SignalType] : null;

  return (
    <Link href={`/post/${item.post_id}`} className="block group">
      <article className="border border-zinc-800 rounded-xl bg-zinc-900/50 px-5 py-4 hover:border-zinc-700 transition-colors flex items-center gap-4">
        {/* Avatar */}
        <img
          src={item.owner_avatar}
          alt=""
          className="w-12 h-12 rounded-lg bg-zinc-800 flex-shrink-0"
          loading="lazy"
        />

        {/* Middle: title, tagline, tags */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-zinc-100 group-hover:text-emerald-400 transition-colors truncate">
              {item.title}
            </span>
            {badge && (
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-xs font-medium bg-zinc-800 flex-shrink-0 ${badge.color}`}
              >
                {badge.emoji} {badge.label}
              </span>
            )}
          </div>
          <p className="text-sm text-zinc-400 truncate mt-0.5">
            {item.summary}
            <span className="text-zinc-600"> · </span>
            <span
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                window.open(repoUrl, "_blank", "noopener,noreferrer");
              }}
              className="text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer"
            >
              {item.full_name}
            </span>
          </p>
          {item.relevance_reason && (
            <p className="text-xs text-emerald-500/80 mt-1">
              {item.relevance_reason}
            </p>
          )}
          <div className="flex items-center gap-2 mt-1.5">
            {item.category && item.category !== "Other" && (
              <span className="text-xs px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
                {item.category}
              </span>
            )}
            {item.language && (
              <span className="text-xs px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
                {item.language}
              </span>
            )}
          </div>
        </div>

        {/* Right: star count + velocity */}
        <div className="flex-shrink-0 text-right">
          <div className="flex items-center gap-1 text-zinc-300 font-semibold">
            <svg
              className="w-4 h-4 text-amber-400"
              fill="currentColor"
              viewBox="0 0 16 16"
            >
              <path d="M8 .25a.75.75 0 01.673.418l1.882 3.815 4.21.612a.75.75 0 01.416 1.279l-3.046 2.97.719 4.192a.75.75 0 01-1.088.791L8 12.347l-3.766 1.98a.75.75 0 01-1.088-.79l.72-4.194L.818 6.374a.75.75 0 01.416-1.28l4.21-.611L7.327.668A.75.75 0 018 .25z" />
            </svg>
            {formatNumber(item.stars)}
          </div>
          {velocity && (
            <span className="text-xs text-emerald-400 font-medium">
              {velocity}
            </span>
          )}
        </div>
      </article>
    </Link>
  );
}
