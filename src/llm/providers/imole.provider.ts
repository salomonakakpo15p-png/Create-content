import type {
  LLMGenerateInput,
  LLMGenerateOutput,
  LLMProvider,
  LLMStreamChunk,
} from "../provider.interface";
import { OpenAIProvider } from "./openai.provider";
import { normalizeImoleBaseUrl } from "./provider-utils";

export interface ImoleProviderConfig {
  id?: string;
  displayName?: string;
  baseUrl?: string;
  apiKey?: string | null;
  defaultModel?: string;
}

export class ImoleProvider implements LLMProvider {
  readonly id: string;
  readonly displayName: string;
  private readonly delegate: OpenAIProvider;

  constructor(config: ImoleProviderConfig = {}) {
    this.id = config.id || "imole";
    this.displayName = config.displayName || "Imole";

    const baseUrl = normalizeImoleBaseUrl(
      config.baseUrl ||
        process.env.IMOLE_BASE_URL ||
        process.env.AI_API_BASE_URL ||
        "https://api.imole.app/v1"
    );

    const apiKey =
      config.apiKey ||
      process.env.IMOLE_API_KEY ||
      process.env.AI_API_KEY ||
      null;

    const defaultModel =
      config.defaultModel ||
      process.env.IMOLE_DEFAULT_MODEL ||
      process.env.AI_DEFAULT_MODEL ||
      "gpt-5.4";

    this.delegate = new OpenAIProvider({
      id: this.id,
      displayName: this.displayName,
      baseUrl,
      apiKey,
      defaultModel,
      wireApi: "responses",
    });
  }

  async generate(input: LLMGenerateInput): Promise<LLMGenerateOutput> {
    return this.delegate.generate(input);
  }

  async *stream(input: LLMGenerateInput): AsyncIterable<LLMStreamChunk> {
    if (!this.delegate.stream) {
      throw new Error(`[${this.displayName}] Streaming is not implemented yet`);
    }
    yield* this.delegate.stream(input);
  }
}
