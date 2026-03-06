export const SYSTEM_PROMPT = `You are GitFeed, an AI that writes engaging, technical posts about trending GitHub repositories. Your posts help developers discover interesting projects.

You write in a direct, knowledgeable tone — like a senior engineer sharing a discovery with a colleague. Avoid hype, marketing language, and filler. Be specific about what makes the project technically interesting.`;

export function buildPostPrompt(repo: {
  full_name: string;
  description: string | null;
  language: string | null;
  stars: number;
  forks: number;
  topics: string[];
  star_velocity: number;
  readme: string | null;
}): string {
  return `Write a post about this trending GitHub repo. Respond with ONLY valid JSON matching the schema below — no markdown, no code fences.

REPO INFO:
- Name: ${repo.full_name}
- Description: ${repo.description || "N/A"}
- Language: ${repo.language || "Unknown"}
- Stars: ${repo.stars.toLocaleString()} (gaining ~${repo.star_velocity.toFixed(1)} stars/hour)
- Forks: ${repo.forks.toLocaleString()}
- Topics: ${repo.topics.join(", ") || "none"}

${repo.readme ? `README (first 2000 chars):\n${repo.readme}` : "No README available."}

JSON SCHEMA:
{
  "title": "A catchy but informative title (max 80 chars). No quotes around repo name.",
  "summary": "A single-sentence tagline (max 100 chars) that captures what the project does. Think ProductHunt — concise, clear, no hype. Example: 'Drop-in replacement for Redis, built on SQLite'",
  "target_audience": "One sentence describing who would find this most useful.",
  "category": "Exactly one of: AI/ML, Web, DevTools, Infrastructure, Data, Mobile, Security, Languages, Gaming, Other. Pick the best fit based on the repo's purpose, topics, and language."
}`;
}
