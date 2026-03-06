import Anthropic from "@anthropic-ai/sdk";
import type { ProjectContext } from "@/types/search";

const MODEL = "claude-haiku-4-5-20251001";

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (!client) {
    client = new Anthropic();
  }
  return client;
}

export async function generateSearchQueries(
  projects: ProjectContext[],
  interests?: string | null,
): Promise<string[]> {
  const anthropic = getClient();

  const message = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 512,
    messages: [
      {
        role: "user",
        content: `Given the developer's project context, generate 10-12 search queries to find relevant GitHub repositories. Focus on WHAT they're building, not what language or framework they use.

CRITICAL: Keep queries SHORT — 1-2 words each. The search engine ANDs all terms, so longer queries return nothing. Use broad, common terms that appear in repo names and descriptions.

Think about:
- Core problems their projects solve
- Complementary tools/libraries
- Similar projects they could learn from
- Adjacent problem spaces

Developer context:
- Projects: ${JSON.stringify(projects)}
${interests ? `- Interests: ${interests}` : ""}

Return JSON: { "queries": ["query1", "query2", ...] }
Each query: 1-2 words MAX. Good examples:
- "AI agent"
- "browser automation"
- "CLI tool"
- "code generation"
- "data pipeline"
- "machine learning"
Bad examples (TOO LONG, will match nothing):
- "AI agent orchestration framework"
- "real-time collaborative canvas"`,
      },
    ],
  });

  const text =
    message.content[0].type === "text" ? message.content[0].text : "";

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    console.error("generate-queries: no JSON found in response:", text.slice(0, 200));
    return [];
  }

  try {
    const parsed = JSON.parse(jsonMatch[0]) as { queries: string[] };
    return (parsed.queries || []).slice(0, 12);
  } catch (e) {
    console.error("generate-queries: JSON parse failed:", e, text.slice(0, 200));
    return [];
  }
}
