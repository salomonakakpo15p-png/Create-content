import type {
  LLMGenerateInput,
  LLMGenerateOutput,
  LLMProvider,
  LLMStreamChunk,
} from "../provider.interface";
import {
  extractChatCompletionsText,
  extractErrorMessage,
  extractUsageTokens,
  normalizeBaseUrl,
} from "./provider-utils";

export interface OpenRouterProviderConfig {
  id?: string;
  displayName?: string;
  apiKey?: string | null;
  baseUrl?: string;
  defaultModel?: string;
}

export class OpenRouterProvider implements LLMProvider {
  readonly id: string;
  readonly displayName: string;
  private readonly apiKey: string | null;
  private readonly baseUrl: string;
  private readonly defaultModel: string;

  constructor(config: OpenRouterProviderConfig = {}) {
    this.id = config.id || "openrouter";
    this.displayName = config.displayName || "OpenRouter";
    this.apiKey = config.apiKey || process.env.OPENROUTER_API_KEY || null;
    this.baseUrl = normalizeBaseUrl(
      config.baseUrl || process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1"
    );
    this.defaultModel =
      config.defaultModel ||
      process.env.OPENROUTER_DEFAULT_MODEL ||
      "meta-llama/llama-3.3-70b-instruct:free";
  }

  async generate(input: LLMGenerateInput): Promise<LLMGenerateOutput> {
    if (!this.apiKey) {
      throw new Error(`[${this.displayName}] Missing API key`);
    }

    const model = input.model || this.defaultModel;
    if (!model) {
      throw new Error(`[${this.displayName}] No model configured`);
    }

    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
        "HTTP-Referer": "https://content-factory-rose.vercel.app",
        "X-Title": "Content Factory",
      },
      body: JSON.stringify({
        model,
        messages: [
          ...(input.systemPrompt
            ? [{ role: "system", content: input.systemPrompt }]
            : []),
          { role: "user", content: input.prompt },
        ],
        temperature: input.temperature ?? 0.7,
        ...(typeof input.maxTokens === "number"
          ? { max_tokens: input.maxTokens }
          : {}),
      }),
    });

    if (!response.ok) {
      throw new Error(`[${this.displayName}] ${await extractErrorMessage(response)}`);
    }

    const payload = await response.json();
    const text = extractChatCompletionsText(payload);

    if (!text) {
      throw new Error(`[${this.displayName}] Empty response text`);
    }

    return {
      text,
      provider: this.id,
      model,
      tokens: extractUsageTokens(payload),
      raw: payload,
    };
  }

  async *stream(_input: LLMGenerateInput): AsyncIterable<LLMStreamChunk> {
    void _input;
    throw new Error(`[${this.displayName}] Streaming is not implemented yet`);
  }
}
