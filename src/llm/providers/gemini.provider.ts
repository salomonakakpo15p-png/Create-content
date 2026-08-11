import type {
  LLMGenerateInput,
  LLMGenerateOutput,
  LLMProvider,
  LLMStreamChunk,
} from "../provider.interface";
import {
  combinePrompts,
  extractErrorMessage,
  extractUsageTokens,
  normalizeBaseUrl,
} from "./provider-utils";

export interface GeminiProviderConfig {
  id?: string;
  displayName?: string;
  apiKey?: string | null;
  baseUrl?: string;
  defaultModel?: string;
}

export class GeminiProvider implements LLMProvider {
  readonly id: string;
  readonly displayName: string;
  private readonly apiKey: string | null;
  private readonly baseUrl: string;
  private readonly defaultModel: string;

  constructor(config: GeminiProviderConfig = {}) {
    this.id = config.id || "gemini";
    this.displayName = config.displayName || "Gemini";
    this.apiKey = config.apiKey || process.env.GEMINI_API_KEY || null;
    this.baseUrl = normalizeBaseUrl(
      config.baseUrl || process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta"
    );
    this.defaultModel =
      config.defaultModel ||
      process.env.GEMINI_DEFAULT_MODEL ||
      "gemini-2.0-flash";
  }

  async generate(input: LLMGenerateInput): Promise<LLMGenerateOutput> {
    if (!this.apiKey) {
      throw new Error(`[${this.displayName}] Missing API key`);
    }

    const model = input.model || this.defaultModel;
    if (!model) {
      throw new Error(`[${this.displayName}] No model configured`);
    }

    const fullPrompt = combinePrompts(input.prompt, input.systemPrompt);
    const endpoint = `${this.baseUrl}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(this.apiKey)}`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: fullPrompt }],
          },
        ],
        generationConfig: {
          temperature: input.temperature ?? 0.7,
          ...(typeof input.maxTokens === "number"
            ? { maxOutputTokens: input.maxTokens }
            : {}),
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`[${this.displayName}] ${await extractErrorMessage(response)}`);
    }

    const payload = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
      usageMetadata?: { totalTokenCount?: number };
    };

    const text = (payload.candidates?.[0]?.content?.parts || [])
      .map((part) => part.text || "")
      .join("\n")
      .trim();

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
