import Anthropic from "@anthropic-ai/sdk";
import type { ProjectContext, RankedResult } from "@/types/search";

const MODEL = "claude-haiku-4-5-20251001";

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (!client) {
    client = new Anthropic();
  }
  return client;
}

interface SearchResult {
  post_id: number;
  full_name: string;
  description: string | null;
  title: string;
  summary: string;
  stars: number;
  language: string | null;
}

export async function rankResults(
  results: SearchResult[],
  projects: ProjectContext[],
  interests?: string | null,
): Promise<RankedResult[]> {
  if (results.length === 0) return [];

  const anthropic = getClient();

  // Trim results for the prompt to avoid token overflow
  const trimmed = results.slice(0, 30).map((r) => ({
    post_id: r.post_id,
    name: r.full_name,
    title: r.title,
    summary: r.summary,
    stars: r.stars,
    lang: r.language,
  }));

  const message = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 2048,
    messages: [
      {
        role: "user",
        content: `Rank these GitHub repos by relevance to the developer's projects. Focus on semantic relevance — would this repo help them build what they're building? Would it solve a problem they likely face?

Return the top 15 most relevant repos only.

Developer context:
- Projects: ${JSON.stringify(projects)}
${interests ? `- Interests: ${interests}` : ""}

Search results:
${JSON.stringify(trimmed)}

Return JSON: { "ranked": [{ "post_id": 123, "relevance_reason": "One sentence: why this matters for their work", "relevance_score": 0.95 }, ...] }

Rules:
- relevance_score: 0.0 to 1.0
- relevance_reason: concise, specific to the developer's projects
- Order by relevance_score descending
- Only include repos with relevance_score >= 0.3`,
      },
    ],
  });

  const text =
    message.content[0].type === "text" ? message.content[0].text : "";

  // Extract JSON object from response — Claude may include commentary
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    console.error("rank-results: no JSON found in response:", text.slice(0, 200));
    return [];
  }

  try {
    const parsed = JSON.parse(jsonMatch[0]) as { ranked: RankedResult[] };
    return parsed.ranked || [];
  } catch (e) {
    console.error("rank-results: JSON parse failed:", e, text.slice(0, 200));
    return [];
  }
}
