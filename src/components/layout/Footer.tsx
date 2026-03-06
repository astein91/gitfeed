export function Footer() {
  return (
    <footer className="border-t border-zinc-800 py-8 mt-12">
      <div className="max-w-3xl mx-auto px-4 text-center text-xs text-zinc-600">
        <p>
          GitFeed discovers trending GitHub repos and generates AI summaries
          daily.
        </p>
        <p className="mt-1">
          Ranked by star acceleration relative to each repo&apos;s own baseline, with a 48-hour decay.
        </p>
        <p className="mt-1">
          Data from GitHub API. Summaries by Claude Haiku.
        </p>
      </div>
    </footer>
  );
}
