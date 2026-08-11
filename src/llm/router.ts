import type {
  LLMGenerateInput,
  LLMGenerateOutput,
  LLMProvider,
  LLMTaskType,
} from "./provider.interface";

export interface LLMRouterOptions {
  defaultProviderId?: string;
  enableRouting?: boolean;
  taskProviders?: Partial<Record<LLMTaskType, string>>;
}

function normalizeProviderId(value?: string): string {
  return (value || "").trim().toLowerCase();
}

export class LLMRouter {
  private readonly providers: LLMProvider[];
  private readonly providersById: Map<string, LLMProvider>;
  private readonly options: LLMRouterOptions;

  constructor(providers: LLMProvider[], options: LLMRouterOptions = {}) {
    this.providers = providers;
    this.options = options;
    this.providersById = new Map(
      providers.map((provider) => [normalizeProviderId(provider.id), provider])
    );
  }

  private buildOrderedProviders(input: LLMGenerateInput): LLMProvider[] {
    const ordered: LLMProvider[] = [];
    const seen = new Set<string>();

    const pushProvider = (providerId?: string) => {
      const normalized = normalizeProviderId(providerId);
      if (!normalized || seen.has(normalized)) return;
      const provider = this.providersById.get(normalized);
      if (!provider) return;
      ordered.push(provider);
      seen.add(normalized);
    };

    pushProvider(input.providerId);

    if (this.options.enableRouting) {
      const taskProviderId = input.taskType
        ? this.options.taskProviders?.[input.taskType]
        : undefined;
      pushProvider(taskProviderId);
    }

    pushProvider(this.options.defaultProviderId);

    for (const provider of this.providers) {
      const normalized = normalizeProviderId(provider.id);
      if (seen.has(normalized)) continue;
      ordered.push(provider);
      seen.add(normalized);
    }

    return ordered;
  }

  async generate(input: LLMGenerateInput): Promise<LLMGenerateOutput> {
    const orderedProviders = this.buildOrderedProviders(input);
    if (orderedProviders.length === 0) {
      throw new Error("No LLM provider available");
    }

    const failures: string[] = [];

    for (const provider of orderedProviders) {
      try {
        return await provider.generate(input);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown provider error";
        failures.push(`${provider.id}: ${message}`);
      }
    }

    throw new Error(
      `All LLM providers failed. ${failures.length > 0 ? failures.join(" | ") : "No details available."}`
    );
  }
}
