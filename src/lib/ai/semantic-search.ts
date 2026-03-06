import { GoogleGenAI } from "@google/genai";

const MODEL = "gemini-3.1-flash-lite-preview";

let ai: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  if (!ai) {
    ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_AI_API_KEY });
  }
  return ai;
}

interface RepoSummary {
  post_id: number;
  full_name: string;
  description: string | null;
  title: string;
  language: string | null;
  topics: string[];
  stars: number;
  score: number;
}

interface SearchResult {
  post_id: number;
  relevance: number;
}

export async function semanticSearch(
  query: string,
  repos: RepoSummary[],
): Promise<number[]> {
  if (repos.length === 0) return [];

  const client = getClient();

  const compact = repos.map((r) => ({
    id: r.post_id,
    name: r.full_name,
    desc: r.description?.slice(0, 100) ?? "",
    title: r.title,
    lang: r.language,
    topics: r.topics?.slice(0, 4) ?? [],
    stars: r.stars,
  }));

  const prompt = `You are a search engine for trending GitHub repositories.

User query: "${query}"

Match repos that are semantically relevant to this query. Think broadly:
- "games" should match game engines, sprite tools, game physics, Unity plugins, etc.
- "AI" should match LLM tools, ML frameworks, data pipelines, model serving, etc.
- "web" should match frontend frameworks, CSS tools, bundlers, APIs, etc.

Repositories:
${JSON.stringify(compact)}

Return JSON: { "results": [{ "post_id": N, "relevance": 0.0-1.0 }] }

Rules:
- Return only repos with relevance >= 0.3
- Order by relevance descending
- Max 20 results`;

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
    console.error("semantic-search: no JSON in response:", text.slice(0, 200));
    return [];
  }

  try {
    const parsed = JSON.parse(jsonMatch[0]) as { results: SearchResult[] };
    return (parsed.results || [])
      .filter((r) => r.relevance >= 0.3)
      .map((r) => r.post_id);
  } catch (e) {
    console.error("semantic-search: JSON parse failed:", e);
    return [];
  }
}
