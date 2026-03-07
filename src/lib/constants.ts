export const CATEGORIES = [
  "AI/ML",
  "Web",
  "DevTools",
  "Infrastructure",
  "Data",
  "Mobile",
  "Security",
  "Languages",
  "Gaming",
  "Other",
] as const;

export type CategoryType = (typeof CATEGORIES)[number];

export type SignalType = "just_launched" | "breakout" | "hidden_gem" | "surging";

export const SIGNAL_BADGES: Record<
  SignalType,
  { emoji: string; label: string; color: string; description: string }
> = {
  just_launched: { emoji: "\u{1F680}", label: "Just Launched", color: "text-blue-400", description: "Created in the last 48 hours" },
  breakout: { emoji: "\u{1F4C8}", label: "Breakout", color: "text-orange-400", description: "Exceptionally high star momentum" },
  hidden_gem: { emoji: "\u{1F48E}", label: "Hidden Gem", color: "text-purple-400", description: "Under 1k stars but gaining fast" },
  surging: { emoji: "\u{1F525}", label: "Surging", color: "text-red-400", description: "Established repo with renewed momentum" },
};
