import Link from "next/link";
import type { FeedItem } from "@/types/database";
import { SIGNAL_BADGES, type SignalType } from "@/lib/constants";

interface PostCardProps {
  item: FeedItem;
}

function cardHref(item: FeedItem): string {
  if (item.has_post === false) {
    return `https://github.com/${item.full_name}`;
  }
  return `/post/${item.post_id}`;
}

function isExternalLink(item: FeedItem): boolean {
  return item.has_post === false;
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

  const href = cardHref(item);
  const external = isExternalLink(item);

  const Wrapper = external
    ? ({ children, className }: { children: React.ReactNode; className: string }) => (
        <a href={href} target="_blank" rel="noopener noreferrer" className={className}>{children}</a>
      )
    : ({ children, className }: { children: React.ReactNode; className: string }) => (
        <Link href={href} className={className}>{children}</Link>
      );

  return (
    <Wrapper className="block group">
      <article className="border border-zinc-800 rounded-xl bg-zinc-900/50 px-4 py-3.5 sm:px-5 sm:py-4 hover:border-zinc-700 transition-colors">
        {/* Top row: avatar, title + badge, stars */}
        <div className="flex items-start gap-3 sm:gap-4">
          <img
            src={item.owner_avatar}
            alt=""
            className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg bg-zinc-800 flex-shrink-0"
            loading="lazy"
          />

          <div className="flex-1 min-w-0">
            {/* Title row */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="font-semibold text-zinc-100 group-hover:text-emerald-400 transition-colors line-clamp-2 sm:line-clamp-1 text-sm sm:text-base">
                  {item.title}
                </span>
              </div>
              {/* Stars — always visible, right-aligned */}
              <div className="flex-shrink-0 text-right">
                <div className="flex items-center gap-1 text-zinc-300 font-semibold text-sm">
                  <svg
                    className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400"
                    fill="currentColor"
                    viewBox="0 0 16 16"
                  >
                    <path d="M8 .25a.75.75 0 01.673.418l1.882 3.815 4.21.612a.75.75 0 01.416 1.279l-3.046 2.97.719 4.192a.75.75 0 01-1.088.791L8 12.347l-3.766 1.98a.75.75 0 01-1.088-.79l.72-4.194L.818 6.374a.75.75 0 01.416-1.28l4.21-.611L7.327.668A.75.75 0 018 .25z" />
                  </svg>
                  {formatNumber(item.stars)}
                </div>
                {velocity && (
                  <span title="Stars gained recently" className="text-xs text-emerald-400 font-medium">
                    {velocity}
                  </span>
                )}
              </div>
            </div>

            {/* Badge + repo name row */}
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              {badge && (
                <span
                  title={badge.description}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-xs font-medium bg-zinc-800 flex-shrink-0 ${badge.color}`}
                >
                  {badge.emoji} {badge.label}
                </span>
              )}
              <span
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  window.open(repoUrl, "_blank", "noopener,noreferrer");
                }}
                className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer truncate"
              >
                {item.full_name}
              </span>
            </div>

            {/* Summary */}
            <p className="text-sm text-zinc-400 line-clamp-2 sm:line-clamp-1 mt-1">
              {item.summary}
            </p>

            {item.relevance_reason && (
              <p className="text-xs text-emerald-500/80 mt-1">
                {item.relevance_reason}
              </p>
            )}

            {/* Tags */}
            <div className="flex items-center gap-2 mt-1.5">
              {item.has_post !== false && item.category && item.category !== "Other" && (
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
        </div>
      </article>
    </Wrapper>
  );
}
