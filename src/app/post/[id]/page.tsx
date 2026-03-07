import { notFound } from "next/navigation";
import Link from "next/link";
import { createServerClient } from "@/lib/supabase/server";
import { SIGNAL_BADGES, type SignalType } from "@/lib/constants";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { StatsBar } from "@/components/feed/StatsBar";

export const revalidate = 3600;

export default async function PostPage({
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

  if (!item) notFound();

  const repoUrl = `https://github.com/${item.full_name}`;

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1 max-w-3xl mx-auto w-full px-4 py-6">
        <Link
          href="/feed"
          className="text-sm text-zinc-500 hover:text-zinc-300 transition-colors mb-4 inline-block"
        >
          ← Back to feed
        </Link>

        <article className="border border-zinc-800 rounded-xl bg-zinc-900/50 p-4 sm:p-6">
          {/* Header */}
          <div className="flex items-start gap-3 sm:gap-4 mb-4">
            <img
              src={item.owner_avatar}
              alt=""
              className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg bg-zinc-800"
            />
            <div className="flex-1 min-w-0">
              <h1 className="text-base sm:text-xl font-bold text-zinc-100 leading-tight">
                {item.title}
              </h1>
              <a
                href={repoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-zinc-500 hover:text-zinc-300 transition-colors mt-0.5 inline-block"
              >
                {item.full_name}
              </a>
              {item.signal && SIGNAL_BADGES[item.signal as SignalType] && (
                <div className="mt-1.5">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-zinc-800 ${SIGNAL_BADGES[item.signal as SignalType].color}`}
                  >
                    {SIGNAL_BADGES[item.signal as SignalType].emoji}{" "}
                    {SIGNAL_BADGES[item.signal as SignalType].label}
                    <span className="text-zinc-500 font-normal ml-0.5">
                      — {SIGNAL_BADGES[item.signal as SignalType].description}
                    </span>
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="mb-5">
            <StatsBar
              stars={item.stars}
              forks={item.forks}
              starVelocity={item.star_velocity}
              language={item.language}
            />
          </div>

          {/* Description */}
          {item.description && (
            <p className="text-sm text-zinc-500 mb-5 border-l-2 border-zinc-800 pl-3">
              {item.description}
            </p>
          )}

          {/* Summary */}
          <div className="mb-5">
            <h2 className="text-xs font-medium text-zinc-500 uppercase tracking-wide mb-2">
              Summary
            </h2>
            <p className="text-sm text-zinc-300 leading-relaxed">
              {item.summary}
            </p>
          </div>

          {/* Target audience */}
          {item.target_audience && (
            <div className="mb-5">
              <h2 className="text-xs font-medium text-zinc-500 uppercase tracking-wide mb-2">
                Who is this for
              </h2>
              <p className="text-sm text-zinc-400">
                {item.target_audience}
              </p>
            </div>
          )}

          {/* Tags */}
          <div className="flex items-center gap-2 mb-5">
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

          {/* Footer */}
          <div className="pt-4 border-t border-zinc-800">
            <a
              href={repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-800 text-sm text-zinc-200 hover:bg-zinc-700 transition-colors font-medium"
            >
              View on GitHub →
            </a>
          </div>
        </article>
      </main>
      <Footer />
    </div>
  );
}
