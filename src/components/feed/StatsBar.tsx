interface StatsBarProps {
  stars: number;
  forks: number;
  starVelocity: number;
  language: string | null;
}

function formatNumber(n: number): string {
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, "") + "k";
  return n.toString();
}

function formatVelocity(v: number, stars: number): string {
  const perWeek = Math.min(v * 24 * 7, stars);
  if (perWeek >= 1000) return "+" + formatNumber(perWeek) + "/wk";
  if (perWeek >= 1) return "+" + Math.round(perWeek) + "/wk";
  const perDay = Math.min(v * 24, stars);
  if (perDay >= 1) return "+" + Math.round(perDay) + "/day";
  return "";
}

const LANGUAGE_COLORS: Record<string, string> = {
  TypeScript: "#3178c6",
  JavaScript: "#f1e05a",
  Python: "#3572A5",
  Rust: "#dea584",
  Go: "#00ADD8",
  Java: "#b07219",
  "C++": "#f34b7d",
  C: "#555555",
  Swift: "#F05138",
  Kotlin: "#A97BFF",
  Ruby: "#701516",
  PHP: "#4F5D95",
  Zig: "#ec915c",
  Dart: "#00B4AB",
  Elixir: "#6e4a7e",
  Haskell: "#5e5086",
  Scala: "#c22d40",
  Shell: "#89e051",
  Lua: "#000080",
};

export function StatsBar({
  stars,
  forks,
  starVelocity,
  language,
}: StatsBarProps) {
  const velocity = formatVelocity(starVelocity, stars);
  const langColor = language ? LANGUAGE_COLORS[language] || "#6b7280" : null;

  return (
    <div className="flex items-center gap-3 text-xs text-zinc-400">
      {language && (
        <span className="flex items-center gap-1">
          <span
            className="w-2.5 h-2.5 rounded-full inline-block"
            style={{ backgroundColor: langColor || "#6b7280" }}
          />
          {language}
        </span>
      )}
      <span className="flex items-center gap-1">
        <svg
          className="w-3.5 h-3.5"
          fill="currentColor"
          viewBox="0 0 16 16"
        >
          <path d="M8 .25a.75.75 0 01.673.418l1.882 3.815 4.21.612a.75.75 0 01.416 1.279l-3.046 2.97.719 4.192a.75.75 0 01-1.088.791L8 12.347l-3.766 1.98a.75.75 0 01-1.088-.79l.72-4.194L.818 6.374a.75.75 0 01.416-1.28l4.21-.611L7.327.668A.75.75 0 018 .25z" />
        </svg>
        {formatNumber(stars)}
      </span>
      {velocity && (
        <span className="text-emerald-400 font-medium">{velocity}</span>
      )}
      <span className="flex items-center gap-1">
        <svg
          className="w-3.5 h-3.5"
          fill="currentColor"
          viewBox="0 0 16 16"
        >
          <path d="M5 5.372v.878c0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75v-.878a2.25 2.25 0 111.5 0v.878a2.25 2.25 0 01-2.25 2.25h-1.5v2.128a2.251 2.251 0 11-1.5 0V8.5h-1.5A2.25 2.25 0 013.5 6.25v-.878a2.25 2.25 0 111.5 0zM5 3.25a.75.75 0 10-1.5 0 .75.75 0 001.5 0zm6.75.75a.75.75 0 100-1.5.75.75 0 000 1.5zM8 12.75a.75.75 0 100-1.5.75.75 0 000 1.5z" />
        </svg>
        {formatNumber(forks)}
      </span>
    </div>
  );
}
