export function PostCardSkeleton() {
  return (
    <div className="border border-zinc-800 rounded-xl bg-zinc-900/50 px-5 py-4 animate-pulse flex items-center gap-4">
      {/* Avatar */}
      <div className="w-12 h-12 rounded-lg bg-zinc-800 flex-shrink-0" />

      {/* Middle */}
      <div className="flex-1 min-w-0">
        <div className="h-4 bg-zinc-800 rounded w-2/3 mb-2" />
        <div className="h-3 bg-zinc-800 rounded w-5/6 mb-2" />
        <div className="flex gap-2">
          <div className="h-5 bg-zinc-800 rounded w-14" />
          <div className="h-5 bg-zinc-800 rounded w-16" />
        </div>
      </div>

      {/* Right */}
      <div className="flex-shrink-0">
        <div className="h-5 bg-zinc-800 rounded w-14 mb-1" />
        <div className="h-3 bg-zinc-800 rounded w-12" />
      </div>
    </div>
  );
}
