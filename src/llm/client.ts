import type {
  LLMGenerateInput,
  LLMGenerateOutput,
  LLMProvider,
  LLMStreamChunk,
  LLMTaskType,
} from "./provider.interface";
import { getProviderRegistry } from "./registry";
import { LLMRouter } from "./router";
import { trackUsage } from "./usage";

export interface GenerateTextParams {
  prompt: string;
  systemPrompt?: string;
  preferredModel?: string;
  taskType?: LLMTaskType;
  providerId?: string;
  temperature?: number;
  maxTokens?: number;
  metadata?: Record<string, unknown>;
}

function buildInput(params: GenerateTextParams): LLMGenerateInput {
  return {
    prompt: params.prompt,
    systemPrompt: params.systemPrompt,
    model: params.preferredModel,
    taskType: params.taskType,
    providerId: params.providerId,
    temperature: params.temperature,
    maxTokens: params.maxTokens,
    metadata: params.metadata,
  };
}

class RoutedLLMClient implements LLMProvider {
  readonly id = "router";
  readonly displayName = "LLM Router";
  private readonly router: LLMRouter;

  constructor(router: LLMRouter) {
    this.router = router;
  }

  async generate(input: LLMGenerateInput): Promise<LLMGenerateOutput> {
    const result = await this.router.generate(input);
    trackUsage(result.provider, result.model, result.tokens);
    return result;
  }

  async *stream(input: LLMGenerateInput): AsyncIterable<LLMStreamChunk> {
    const result = await this.generate(input);
    yield { text: result.text, done: true, raw: result.raw };
  }
}

export async function createLLMClient(): Promise<LLMProvider> {
  const registry = await getProviderRegistry();
  const router = new LLMRouter(registry.providers, {
    defaultProviderId: registry.defaultProviderId,
    enableRouting: registry.enableRouting,
    taskProviders: registry.taskProviders,
  });
  return new RoutedLLMClient(router);
}

export async function generateText(
  params: GenerateTextParams
): Promise<LLMGenerateOutput> {
  const client = await createLLMClient();
  return client.generate(buildInput(params));
}
