import Anthropic from "@anthropic-ai/sdk";
import { SYSTEM_PROMPT, buildPostPrompt } from "./prompts";
import type { GeneratedPost } from "@/types/pipeline";

const MODEL = "claude-haiku-4-5-20251001";

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (!client) {
    client = new Anthropic();
  }
  return client;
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
  const anthropic = getClient();

  const message = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 1024,
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: buildPostPrompt(repo),
      },
    ],
  });

  const text =
    message.content[0].type === "text" ? message.content[0].text : "";

  // Parse JSON — strip markdown fences if the model adds them
  const cleaned = text.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "");
  const parsed = JSON.parse(cleaned) as GeneratedPost;

  // Validate required fields
  if (!parsed.title || !parsed.summary) {
    throw new Error("Generated post missing required fields");
  }

  return parsed;
}
