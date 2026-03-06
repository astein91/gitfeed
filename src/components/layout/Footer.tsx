export function Footer() {
  return (
    <footer className="border-t border-zinc-800 py-8 mt-12">
      <div className="max-w-3xl mx-auto px-4 text-center text-xs text-zinc-600">
        <p>
          GitFeed discovers trending GitHub repos and generates AI summaries
          every 6 hours.
        </p>
        <p className="mt-1">
          Data from GitHub API. Summaries by Claude Sonnet.
        </p>
      </div>
    </footer>
  );
}
