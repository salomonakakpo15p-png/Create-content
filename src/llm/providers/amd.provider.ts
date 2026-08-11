import type {
  LLMGenerateInput,
  LLMGenerateOutput,
  LLMProvider,
  LLMStreamChunk,
} from "../provider.interface";

export interface AMDProviderConfig {
  id?: string;
  displayName?: string;
  endpoint?: string;
  apiKey?: string | null;
  defaultModel?: string;
}

export class AMDProvider implements LLMProvider {
  readonly id: string;
  readonly displayName: string;
  readonly endpoint: string | null;
  readonly apiKey: string | null;
  readonly defaultModel: string;

  constructor(config: AMDProviderConfig = {}) {
    this.id = config.id || "amd";
    this.displayName = config.displayName || "AMD";
    this.endpoint = config.endpoint || process.env.AMD_LLM_ENDPOINT || null;
    this.apiKey = config.apiKey || process.env.AMD_API_KEY || null;
    this.defaultModel =
      config.defaultModel ||
      process.env.AMD_DEFAULT_MODEL ||
      "amd-default-model";
  }

  async generate(_input: LLMGenerateInput): Promise<LLMGenerateOutput> {
    void _input;
    throw new Error(
      `[${this.displayName}] Provider stub ready, but not implemented yet. Configure AMD endpoint integration.`
    );
  }

  async *stream(_input: LLMGenerateInput): AsyncIterable<LLMStreamChunk> {
    void _input;
    throw new Error(
      `[${this.displayName}] Streaming stub ready, but not implemented yet.`
    );
  }
}
