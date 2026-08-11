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
  extractResponsesText,
  extractUsageTokens,
  normalizeBaseUrl,
} from "./provider-utils";

type OpenAIWireApi = "responses" | "chat_completions";

export interface OpenAIProviderConfig {
  id: string;
  displayName?: string;
  baseUrl: string;
  apiKey: string | null;
  defaultModel: string;
  wireApi?: OpenAIWireApi;
}

export class OpenAIProvider implements LLMProvider {
  readonly id: string;
  readonly displayName: string;
  private readonly baseUrl: string;
  private readonly apiKey: string | null;
  private readonly defaultModel: string;
  private readonly wireApi: OpenAIWireApi;

  constructor(config: OpenAIProviderConfig) {
    this.id = config.id;
    this.displayName = config.displayName || config.id;
    this.baseUrl = normalizeBaseUrl(config.baseUrl);
    this.apiKey = config.apiKey;
    this.defaultModel = config.defaultModel;
    this.wireApi = config.wireApi || "responses";
  }

  async generate(input: LLMGenerateInput): Promise<LLMGenerateOutput> {
    if (!this.apiKey) {
      throw new Error(`[${this.displayName}] Missing API key`);
    }

    const model = input.model || this.defaultModel;
    if (!model) {
      throw new Error(`[${this.displayName}] No model configured`);
    }

    const response = this.wireApi === "responses"
      ? await fetch(`${this.baseUrl}/responses`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.apiKey}`,
          },
          body: JSON.stringify({
            model,
            input: combinePrompts(input.prompt, input.systemPrompt),
            temperature: input.temperature ?? 0.7,
            ...(typeof input.maxTokens === "number"
              ? { max_output_tokens: input.maxTokens }
              : {}),
          }),
        })
      : await fetch(`${this.baseUrl}/chat/completions`, {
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
    const text = this.wireApi === "responses"
      ? extractResponsesText(payload)
      : extractChatCompletionsText(payload);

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
