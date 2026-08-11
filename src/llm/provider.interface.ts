export type LLMTaskType =
  | "default"
  | "fast"
  | "deep"
  | "research"
  | "review"
  | "strategy"
  | "content"
  | "planning";

export interface LLMGenerateInput {
  prompt: string;
  systemPrompt?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  taskType?: LLMTaskType;
  providerId?: string;
  metadata?: Record<string, unknown>;
}

export interface LLMGenerateOutput {
  text: string;
  provider: string;
  model: string;
  tokens: number;
  raw?: unknown;
}

export interface LLMStreamChunk {
  text: string;
  done?: boolean;
  raw?: unknown;
}

export interface LLMProvider {
  id: string;
  displayName: string;
  generate(input: LLMGenerateInput): Promise<LLMGenerateOutput>;
  stream?(input: LLMGenerateInput): AsyncIterable<LLMStreamChunk>;
}
