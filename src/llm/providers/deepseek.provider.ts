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

export interface DeepSeekProviderConfig {
  id?: string;
  displayName?: string;
  apiKey?: string | null;
  baseUrl?: string;
  defaultModel?: string;
}

export class DeepSeekProvider implements LLMProvider {
  readonly id: string;
  readonly displayName: string;
  private readonly apiKey: string | null;
  private readonly baseUrl: string;
  private readonly defaultModel: string;

  constructor(config: DeepSeekProviderConfig = {}) {
    this.id = config.id || "deepseek";
    this.displayName = config.displayName || "DeepSeek";
    this.apiKey = config.apiKey || process.env.DEEPSEEK_API_KEY || null;
    this.baseUrl = normalizeBaseUrl(
      config.baseUrl || process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com"
    );
    this.defaultModel =
      config.defaultModel ||
      process.env.DEEPSEEK_DEFAULT_MODEL ||
      "deepseek-v4-flash";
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
