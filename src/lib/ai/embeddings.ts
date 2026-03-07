import { GoogleGenAI } from "@google/genai";

const MODEL = "gemini-embedding-001";
const DIMENSIONS = 768;

let ai: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  if (!ai) {
    ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_AI_API_KEY });
  }
  return ai;
}

/** Embed a single text string → 768-dim vector */
export async function embedText(text: string): Promise<number[]> {
  const client = getClient();
  const result = await client.models.embedContent({
    model: MODEL,
    contents: text,
    config: { outputDimensionality: DIMENSIONS },
  });
  return result.embeddings?.[0]?.values ?? [];
}

/** Embed multiple texts in one call (max 100 per batch) → array of 768-dim vectors */
export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];

  const client = getClient();
  const results: number[][] = [];

  // Gemini batch limit is 100
  for (let i = 0; i < texts.length; i += 100) {
    const batch = texts.slice(i, i + 100);
    const response = await client.models.embedContent({
      model: MODEL,
      contents: batch,
      config: { outputDimensionality: DIMENSIONS },
    });
    for (const emb of response.embeddings ?? []) {
      results.push(emb.values ?? []);
    }
  }

  return results;
}
