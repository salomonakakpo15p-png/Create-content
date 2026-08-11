import type {
  LLMGenerateInput,
  LLMGenerateOutput,
  LLMProvider,
  LLMStreamChunk,
} from "../provider.interface";
import {
  combinePrompts,
  extractChatCompletionsText,
  extractErrorMessage,
  extractUsageTokens,
  normalizeBaseUrl,
} from "./provider-utils";

export interface GroqProviderConfig {
  id?: string;
  displayName?: string;
  apiKey?: string | null;
  baseUrl?: string;
  defaultModel?: string;
}

export class GroqProvider implements LLMProvider {
  readonly id: string;
  readonly displayName: string;
  private readonly apiKey: string | null;
  private readonly baseUrl: string;
  private readonly defaultModel: string;

  constructor(config: GroqProviderConfig = {}) {
    this.id = config.id || "groq";
    this.displayName = config.displayName || "Groq";
    this.apiKey = config.apiKey || process.env.GROQ_API_KEY || null;
    this.baseUrl = normalizeBaseUrl(
      config.baseUrl || process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1"
    );
    this.defaultModel =
      config.defaultModel ||
      process.env.GROQ_DEFAULT_MODEL ||
      "llama-3.3-70b-versatile";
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
