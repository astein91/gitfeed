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

  const client = getClient();

  // Trim results for the prompt to avoid token overflow
  const trimmed = results.slice(0, 30).map((r) => ({
    post_id: r.post_id,
    name: r.full_name,
    title: r.title,
    summary: r.summary,
    stars: r.stars,
    lang: r.language,
  }));

  const response = await client.models.generateContent({
    model: MODEL,
    contents: `Rank these GitHub repos by relevance to the developer's projects. Focus on semantic relevance — would this repo help them build what they're building? Would it solve a problem they likely face?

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
    config: {
      responseMimeType: "application/json",
      temperature: 0.3,
    },
  });

  const text = response.text ?? "";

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
