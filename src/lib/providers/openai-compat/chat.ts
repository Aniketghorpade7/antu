import { ProviderError, type ChatMessage, type ChatModel } from "../types";

/**
 * Any OpenAI-compatible /chat/completions endpoint. Sarvam's /v2/chat/completions
 * is one (docs.sarvam.ai/api-reference/chat/chat-completions-v2), so the same class
 * serves Sarvam today and any other compatible vendor tomorrow via env vars.
 */
export class OpenAICompatChat implements ChatModel {
  constructor(
    private cfg: {
      name: string;
      baseUrl: string; // e.g. https://api.sarvam.ai/v2
      apiKey: string;
      model: string;
      authHeader: string; // "api-subscription-key" | "authorization"
      reasoningEffort?: string;
    },
  ) {}

  async complete(messages: ChatMessage[], opts: { temperature?: number; maxTokens?: number; signal?: AbortSignal } = {}) {
    const auth: Record<string, string> =
      this.cfg.authHeader.toLowerCase() === "authorization"
        ? { authorization: `Bearer ${this.cfg.apiKey}` }
        : { [this.cfg.authHeader]: this.cfg.apiKey };
    const res = await fetch(`${this.cfg.baseUrl}/chat/completions`, {
      method: "POST",
      signal: opts.signal,
      headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify({
        model: this.cfg.model,
        messages,
        temperature: opts.temperature ?? 0.8,
        max_tokens: opts.maxTokens ?? 400, // reasoning tokens count toward this on Sarvam
        ...(this.cfg.reasoningEffort ? { reasoning_effort: this.cfg.reasoningEffort } : {}),
      }),
    });
    if (!res.ok) throw new ProviderError(this.cfg.name, res.status, await res.text());
    const json = (await res.json()) as { choices?: { message?: { content?: string | null }; finish_reason?: string }[] };
    const choice = json.choices?.[0];
    const content = choice?.message?.content ?? "";
    if (!content.trim() && choice?.finish_reason === "length") {
      // Reasoning models can burn the whole budget before answering.
      throw new ProviderError(this.cfg.name, 200, "empty reply: max_tokens used up (reasoning model?); raise maxTokens or set CHAT_REASONING_EFFORT=none");
    }
    return content;
  }
}
