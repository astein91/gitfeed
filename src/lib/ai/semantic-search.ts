import { GoogleGenAI } from "@google/genai";

const MODEL = "gemini-3.1-flash-lite-preview";

let ai: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  if (!ai) {
    ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_AI_API_KEY });
  }
  return ai;
}

export interface RepoCandidate {
  repo_id: number;
  full_name: string;
  description: string | null;
  title: string;
  summary: string;
  language: string | null;
  topics: string[];
  stars: number;
}

interface RankedResult {
  repo_id: number;
  relevance: number;
}

/**
 * Re-ranks a pre-filtered list of repo candidates using Gemini.
 * Expects a small shortlist (30-50 items) from FTS, not the full corpus.
 * Returns repo_ids ordered by semantic relevance.
 */
export async function semanticRerank(
  query: string,
  candidates: RepoCandidate[],
): Promise<number[]> {
  if (candidates.length === 0) return [];

  const client = getClient();

  const compact = candidates.map((r) => ({
    id: r.repo_id,
    name: r.full_name,
    desc: r.description?.slice(0, 80) ?? "",
    title: r.title,
    summary: r.summary?.slice(0, 80) ?? "",
    lang: r.language,
    topics: r.topics?.slice(0, 4) ?? [],
    stars: r.stars,
  }));

  const prompt = `You are a search re-ranker for GitHub repositories.

User query: "${query}"

These repos already matched a keyword search. Re-rank them by semantic relevance.
Think broadly:
- "games" should match game engines, sprite tools, game physics, Unity plugins, etc.
- "AI" should match LLM tools, ML frameworks, data pipelines, model serving, etc.
- "web" should match frontend frameworks, CSS tools, bundlers, APIs, etc.

Repositories:
${JSON.stringify(compact)}

Return JSON: { "results": [{ "repo_id": N, "relevance": 0.0-1.0 }] }

Rules:
- Return only repos with relevance >= 0.3
- Order by relevance descending
- Max 20 results`;

  try {
    const response = await client.models.generateContent({
      model: MODEL,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0,
      },
    });

    const text = response.text ?? "";
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.error("semantic-rerank: no JSON in response:", text.slice(0, 200));
      return candidates.map((c) => c.repo_id);
    }

    const parsed = JSON.parse(jsonMatch[0]) as { results: RankedResult[] };
    return (parsed.results || [])
      .filter((r) => r.relevance >= 0.3)
      .map((r) => r.repo_id);
  } catch (e) {
    console.error("semantic-rerank failed, returning FTS order:", e);
    return candidates.map((c) => c.repo_id);
  }
}
