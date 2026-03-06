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
  { emoji: string; label: string; color: string }
> = {
  just_launched: { emoji: "\u{1F680}", label: "Just Launched", color: "text-blue-400" },
  breakout: { emoji: "\u{1F4C8}", label: "Breakout", color: "text-orange-400" },
  hidden_gem: { emoji: "\u{1F48E}", label: "Hidden Gem", color: "text-purple-400" },
  surging: { emoji: "\u{1F525}", label: "Surging", color: "text-red-400" },
};
