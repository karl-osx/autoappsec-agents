import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

// The user requested claude-haiku for cost efficiency on PR events.
const MODEL = "claude-haiku-4-5";

/** Strip markdown code fences and parse JSON returned by Claude. */
export function parseJson<T>(raw: string): T {
  const stripped = raw
    .replace(/^```(?:json)?\s*/m, "")
    .replace(/\s*```\s*$/m, "")
    .trim();
  return JSON.parse(stripped) as T;
}

/**
 * Call Claude with a system prompt (cached) and a user message containing
 * the PR diff context (also cached) plus a task-specific request.
 *
 * Prompt render order: system → user[cachedContext + taskPrompt]
 * Both the system prompt and the large diff block are marked ephemeral so
 * repeated agent calls in the same orchestrator run share the cached prefix.
 */
export async function callClaudeWithContext(
  systemPrompt: string,
  cachedContext: string,
  taskPrompt: string,
  maxTokens = 4096,
): Promise<string> {
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    system: [
      {
        type: "text",
        text: systemPrompt,
        cache_control: { type: "ephemeral" },
      },
    ],
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: cachedContext,
            cache_control: { type: "ephemeral" },
          },
          {
            type: "text",
            text: taskPrompt,
          },
        ],
      },
    ],
  });

  const block = response.content.find((b) => b.type === "text");
  if (!block || block.type !== "text") {
    throw new Error("No text block in Claude response");
  }

  const usage = response.usage;
  console.log(
    `[claude] in=${usage.input_tokens} out=${usage.output_tokens}` +
      ` cache_read=${(usage as { cache_read_input_tokens?: number }).cache_read_input_tokens ?? 0}` +
      ` cache_write=${(usage as { cache_creation_input_tokens?: number }).cache_creation_input_tokens ?? 0}`,
  );

  return block.text;
}

/** Simple single-turn call without caching (used for small requests). */
export async function callClaude(
  systemPrompt: string,
  userMessage: string,
  maxTokens = 4096,
): Promise<string> {
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    system: [
      {
        type: "text",
        text: systemPrompt,
        cache_control: { type: "ephemeral" },
      },
    ],
    messages: [{ role: "user", content: userMessage }],
  });

  const block = response.content.find((b) => b.type === "text");
  if (!block || block.type !== "text") {
    throw new Error("No text block in Claude response");
  }
  return block.text;
}
