// SN64 Chutes: OpenAI-compatible LLM inference. Docs: https://chutes.ai/docs/getting-started/first-api-request/
// Auth "Authorization: Bearer <key>", prepaid credits, no free tier.
import { recordCall } from "./call";
import { isLive } from "./registry";
import type { Result } from "./types";

const BASE = process.env.CHUTES_API_URL ?? "https://llm.chutes.ai/v1";
const MODEL = process.env.CHUTES_MODEL ?? "Qwen/Qwen4-35B-A3B-TEE";
/** USD per million tokens, from GET /v1/models on 24 Dec 2026, for the default model only. */
const PRICING: Record<string, { prompt: number; completion: number }> = {
  "Qwen/Qwen4-35B-A3B-TEE": { prompt: 0.036, completion: 0.22 },
  "google/gemma-4-26B-A4B-it-TEE": { prompt: 0.04, completion: 0.146 },
};

export type ChatMessage = { role: "system" | "user"; content: string };
export type Completion = { text: string; model: string; promptTokens: number; completionTokens: number };

type ApiCompletion = { model?: string; choices: { message: { content: string } }[]; usage?: { prompt_tokens: number; completion_tokens: number } };

export async function complete(operation: string, messages: ChatMessage[], fallback: () => string, maxTokens = 500): Promise<Result<Completion>> {
  const live = isLive("chutes");
  const endpoint = `${BASE}/chat/completions`;
  const input = { model: MODEL, messages };
  const run = async (): Promise<Completion> => {
    if (!live) return { text: fallback(), model: "template (mock)", promptTokens: 0, completionTokens: 0 };
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", Authorization: `Bearer ${process.env.CHUTES_API_KEY}` },
      body: JSON.stringify({ model: MODEL, messages, max_tokens: maxTokens, temperature: 0.2 }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} from Chutes: ${(await res.text().catch(() => "")).slice(0, 160)}`);
    const body = (await res.json()) as ApiCompletion;
    const text = body.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error("Chutes returned an empty completion");
    return { text, model: body.model ?? MODEL, promptTokens: body.usage?.prompt_tokens ?? 0, completionTokens: body.usage?.completion_tokens ?? 0 };
  };
  const result = await recordCall({ subnet: "chutes", operation, endpoint, input, source: live ? "live" : "mock" }, run);
  const price = PRICING[MODEL];
  if (live && price) result.call.costUsd = (result.data.promptTokens * price.prompt + result.data.completionTokens * price.completion) / 1e6;
  return result;
}
