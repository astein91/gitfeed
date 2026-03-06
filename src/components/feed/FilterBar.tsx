"use client";

import { CATEGORIES } from "@/lib/constants";

interface FilterBarProps {
  category: string;
  language: string;
  onCategoryChange: (category: string) => void;
  onLanguageChange: (language: string) => void;
}

const LANGUAGES = [
  "All",
  "TypeScript",
  "Python",
  "Rust",
  "Go",
  "JavaScript",
  "Java",
  "C++",
  "Swift",
  "Kotlin",
  "Zig",
];

export function FilterBar({
  category,
  language,
  onCategoryChange,
  onLanguageChange,
}: FilterBarProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      {/* Category tabs */}
      <div className="flex gap-1 bg-zinc-900 rounded-lg p-1 overflow-x-auto">
        <button
          onClick={() => onCategoryChange("all")}
          className={`px-3 py-1.5 text-sm rounded-md transition-colors whitespace-nowrap ${
            category === "all"
              ? "bg-zinc-800 text-zinc-100 font-medium"
              : "text-zinc-500 hover:text-zinc-300"
          }`}
        >
          All
        </button>
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => onCategoryChange(cat)}
            className={`px-3 py-1.5 text-sm rounded-md transition-colors whitespace-nowrap ${
              category === cat
                ? "bg-zinc-800 text-zinc-100 font-medium"
                : "text-zinc-500 hover:text-zinc-300"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Language select */}
      <select
        value={language}
        onChange={(e) => onLanguageChange(e.target.value)}
        className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 text-sm text-zinc-300 outline-none focus:border-zinc-700 cursor-pointer flex-shrink-0"
      >
        {LANGUAGES.map((lang) => (
          <option key={lang} value={lang === "All" ? "all" : lang}>
            {lang === "All" ? "All Languages" : lang}
          </option>
        ))}
      </select>
    </div>
  );
}
