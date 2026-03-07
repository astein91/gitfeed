import { GoogleGenAI } from "@google/genai";
import type { ProjectContext, RankedResult } from "@/types/search";

const MODEL = "gemini-3.1-flash-lite-preview";

let ai: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  if (!ai) {
    ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_AI_API_KEY });
  }
  return ai;
}

export interface FeedSummary {
  post_id: number;
  full_name: string;
  description: string | null;
  title: string;
  summary: string;
  stars: number;
  language: string | null;
  topics: string[];
  score: number | null;
}

function blendScore(relevance: number, trending: number, maxTrending: number): number {
  const norm = maxTrending > 0 ? trending / maxTrending : 0;
  return relevance * 0.7 + norm * 0.3;
}

export function blendResults(
  ranked: RankedResult[],
  scoreMap: Map<number, number>,
): RankedResult[] {
  const maxTrending = Math.max(0, ...scoreMap.values());
  return ranked
    .map((r) => ({
      ...r,
      relevance_score: blendScore(
        r.relevance_score,
        scoreMap.get(r.post_id) ?? 0,
        maxTrending,
      ),
    }))
    .sort((a, b) => b.relevance_score - a.relevance_score);
}

export async function personalizeFeed(
  feedItems: FeedSummary[],
  projects: ProjectContext[],
  interests?: string | null,
): Promise<RankedResult[]> {
  if (feedItems.length === 0 || projects.length === 0) return [];

  const client = getClient();

  const trimmed = feedItems.map((f) => ({
    post_id: f.post_id,
    name: f.full_name,
    desc: f.description?.slice(0, 120) ?? "",
    title: f.title,
    summary: f.summary.slice(0, 200),
    stars: f.stars,
    lang: f.language,
    topics: f.topics?.slice(0, 5) ?? [],
  }));

  const projectBlock = projects
    .map(
      (p) =>
        `- ${p.name}: ${p.description}${p.goals.length > 0 ? `\n  Goals: ${p.goals.join(", ")}` : ""}`,
    )
    .join("\n");

  const prompt = `You are analyzing trending GitHub repositories for a developer.

## Developer Profile
${projectBlock}
${interests ? `- Interests: ${interests}` : ""}

## Your Task
Think about what this developer is building and what they'll need next.
Consider:
- Tools/libraries that solve problems they likely face RIGHT NOW
- Projects in adjacent spaces they could learn from or integrate
- Emerging tools that could improve their workflow
- Infrastructure/patterns relevant to their architecture

## Trending Repositories
${JSON.stringify(trimmed)}

Return JSON: { "results": [{ "post_id": N, "relevance_reason": "...", "relevance_score": 0.0-1.0 }] }

Rules:
- Return top 15 most relevant repos only
- relevance_reason: Be SPECIFIC about WHY this matters for THEIR work. Reference their projects by name. Example: "Your GitTrends pipeline could use this for scheduled job monitoring instead of bare cron" — NOT "useful for backend development"
- relevance_score: 0.0 to 1.0, only include >= 0.3
- Order by relevance_score descending`;

  const response = await client.models.generateContent({
    model: MODEL,
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      temperature: 0.3,
    },
  });

  const text = response.text ?? "";

  // With responseMimeType=application/json, the response should be clean JSON
  // but extract from braces as a safety net
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    console.error(
      "personalize-feed: no JSON found in response:",
      text.slice(0, 200),
    );
    return [];
  }

  try {
    const parsed = JSON.parse(jsonMatch[0]) as { results: RankedResult[] };
    return (parsed.results || []).filter((r) => r.relevance_score >= 0.3);
  } catch (e) {
    console.error(
      "personalize-feed: JSON parse failed:",
      e,
      text.slice(0, 200),
    );
    return [];
  }
}
