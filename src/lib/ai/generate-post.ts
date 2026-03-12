import { GoogleGenAI } from "@google/genai";
import { SYSTEM_PROMPT, buildPostPrompt } from "./prompts";
import type { GeneratedPost } from "@/types/pipeline";

const MODEL = "gemini-3.1-flash-lite-preview";

let ai: GoogleGenAI | null = null;

function getClient(): GoogleGenAI {
  if (!ai) {
    ai = new GoogleGenAI({ apiKey: process.env.GOOGLE_AI_API_KEY });
  }
  return ai;
}

export async function generatePost(repo: {
  full_name: string;
  description: string | null;
  language: string | null;
  stars: number;
  forks: number;
  topics: string[];
  star_velocity: number;
  readme: string | null;
}): Promise<GeneratedPost> {
  const client = getClient();

  const response = await client.models.generateContent({
    model: MODEL,
    contents: buildPostPrompt(repo),
    config: {
      systemInstruction: SYSTEM_PROMPT,
      responseMimeType: "application/json",
      temperature: 0.3,
    },
  });

  const text = response.text ?? "";

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error("generate-post: no JSON found in response");
  }

  const parsed = JSON.parse(jsonMatch[0]) as GeneratedPost;

  // Validate required fields
  if (!parsed.title || !parsed.summary) {
    throw new Error("Generated post missing required fields");
  }

  return parsed;
}
