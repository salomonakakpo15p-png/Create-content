import { createClient } from "@supabase/supabase-js";
import { getLLMConfig, getSupabaseConfig } from "@/lib/config";
import type { LLMTaskType } from "./provider.interface";
import { AMDProvider } from "./providers/amd.provider";
import { DeepSeekProvider } from "./providers/deepseek.provider";
import { GeminiProvider } from "./providers/gemini.provider";
import { GroqProvider } from "./providers/groq.provider";
import { ImoleProvider } from "./providers/imole.provider";
import { OpenAIProvider } from "./providers/openai.provider";
import { OpenRouterProvider } from "./providers/openrouter.provider";
import { SiliconFlowProvider } from "./providers/siliconflow.provider";

type ProviderKind = "imole" | "openai" | "gemini" | "amd" | "groq" | "deepseek" | "openrouter" | "siliconflow";

interface ApiProviderRow {
  id: string;
  name: string;
  base_url: string;
  api_key: string | null;
  wire_api: "responses" | "chat_completions";
  is_active: boolean;
  priority: number;
  models: string[];
  config: Record<string, unknown> | null;
}

interface ProviderEntry {
  id: string;
  priority: number;
  provider:
    | ImoleProvider
    | OpenAIProvider
    | GeminiProvider
    | AMDProvider
    | GroqProvider
    | DeepSeekProvider
    | OpenRouterProvider
    | SiliconFlowProvider;
}

export interface ProviderRegistry {
  providers: Array<ProviderEntry["provider"]>;
  defaultProviderId: string;
  enableRouting: boolean;
  taskProviders: Partial<Record<LLMTaskType, string>>;
}

const CACHE_TTL_MS = 30_000;
let cache: { at: number; value: ProviderRegistry } | null = null;

function slugify(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function normalizeProviderId(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (normalized === "twitter") return "x";
  return normalized;
}

function inferProviderKind(row: ApiProviderRow): ProviderKind {
  const config = row.config || {};
  const configured = typeof config.provider === "string"
    ? normalizeProviderId(config.provider)
    : "";

  if (configured === "imole" || configured === "openai" || configured === "gemini" || configured === "amd" || configured === "groq" || configured === "deepseek" || configured === "openrouter" || configured === "siliconflow") {
    return configured;
  }

  const name = normalizeProviderId(row.name);
  const base = normalizeProviderId(row.base_url);

  if (name.includes("imole") || base.includes("imole.app")) return "imole";
  if (name.includes("gemini") || base.includes("generativelanguage.googleapis.com")) return "gemini";
  if (name.includes("amd") || base.includes("amd")) return "amd";
  if (name.includes("groq") || base.includes("groq.com")) return "groq";
  if (name.includes("deepseek") || base.includes("deepseek")) return "deepseek";
  if (name.includes("openrouter") || base.includes("openrouter.ai")) return "openrouter";
  if (name.includes("siliconflow") || base.includes("siliconflow")) return "siliconflow";
  return "openai";
}

function inferProviderId(row: ApiProviderRow, kind: ProviderKind): string {
  const config = row.config || {};
  const configuredId =
    typeof config.provider_id === "string" ? normalizeProviderId(config.provider_id) : "";
  if (configuredId) return configuredId;

  const nameId = slugify(row.name);
  if (!nameId) return kind;
  if (nameId === "twitter") return "x";

  if (kind === "imole" && nameId.includes("imole")) return "imole";
  if (kind === "openai" && nameId === "openai") return "openai";
  if (kind === "gemini" && nameId.includes("gemini")) return "gemini";
  if (kind === "amd" && nameId.includes("amd")) return "amd";

  return nameId;
}

function parseModelList(row: ApiProviderRow): string[] {
  if (Array.isArray(row.models)) {
    return row.models.filter((model) => typeof model === "string" && model.trim());
  }
  return [];
}

function resolveApiKey(kind: ProviderKind, row: ApiProviderRow): string | null {
  if (row.api_key) return row.api_key;

  const { providers } = getLLMConfig();
  if (kind === "openai") {
    return providers.openai.apiKey || providers.imole.apiKey;
  }
  return providers[kind].apiKey;
}

function getSupabaseForProviderRead() {
  const { url, publishableKey } = getSupabaseConfig();
  if (!url || !publishableKey) return null;
  return createClient(url, publishableKey);
}

async function loadDbProviders(): Promise<ProviderEntry[]> {
  const supabase = getSupabaseForProviderRead();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("api_providers")
    .select("*")
    .eq("is_active", true)
    .order("priority", { ascending: true });

  if (error) {
    console.warn("[LLM] Failed to fetch providers from DB:", error.message);
    return [];
  }

  const rows = (data || []) as ApiProviderRow[];
  const entries: ProviderEntry[] = [];
  const usedIds = new Set<string>();

  for (const row of rows) {
    const kind = inferProviderKind(row);
    const candidateId = inferProviderId(row, kind);
    const models = parseModelList(row);
    const model = models[0] || "";
    const apiKey = resolveApiKey(kind, row);

    if (!apiKey) continue;

    let finalId = candidateId;
    if (usedIds.has(finalId)) {
      finalId = `${candidateId}-${row.id.slice(0, 8)}`;
    }
    usedIds.add(finalId);

    if (kind === "imole") {
      entries.push({
        id: finalId,
        priority: row.priority || 1,
        provider: new ImoleProvider({
          id: finalId,
          displayName: row.name,
          baseUrl: row.base_url,
          apiKey,
          defaultModel: model || "gpt-5.4",
        }),
      });
      continue;
    }

    if (kind === "gemini") {
      entries.push({
        id: finalId,
        priority: row.priority || 1,
        provider: new GeminiProvider({
          id: finalId,
          displayName: row.name,
          apiKey,
          baseUrl: row.base_url,
          defaultModel: model || "gemini-1.5-flash",
        }),
      });
      continue;
    }

    if (kind === "amd") {
      entries.push({
        id: finalId,
        priority: row.priority || 1,
        provider: new AMDProvider({
          id: finalId,
          displayName: row.name,
          endpoint: row.base_url,
          apiKey,
          defaultModel: model || "amd-default-model",
        }),
      });
      continue;
    }

    entries.push({
      id: finalId,
      priority: row.priority || 1,
      provider: new OpenAIProvider({
        id: finalId,
        displayName: row.name,
        baseUrl: row.base_url,
        apiKey,
        defaultModel: model || "gpt-4o-mini",
        wireApi: row.wire_api || "responses",
      }),
    });
  }

  return entries;
}

function loadEnvProviders(): ProviderEntry[] {
  const providers: ProviderEntry[] = [];
  const envConfig = getLLMConfig().providers;

  const groqKey = envConfig.groq.apiKey;
  if (groqKey) {
    providers.push({
      id: "groq",
      priority: 1,
      provider: new GroqProvider({
        id: "groq",
        displayName: "Groq (env)",
      }),
    });
  }

  const deepseekKey = envConfig.deepseek.apiKey;
  if (deepseekKey) {
    providers.push({
      id: "deepseek",
      priority: 2,
      provider: new DeepSeekProvider({
        id: "deepseek",
        displayName: "DeepSeek (env)",
      }),
    });
  }

  const openaiKey = envConfig.openai.apiKey;
  if (openaiKey) {
    providers.push({
      id: "openai",
      priority: 3,
      provider: new OpenAIProvider({
        id: "openai",
        displayName: "OpenAI (env)",
        baseUrl: envConfig.openai.baseUrl || "https://api.openai.com/v1",
        apiKey: openaiKey,
        defaultModel: envConfig.openai.defaultModel || "gpt-4o-mini",
        wireApi: "chat_completions",
      }),
    });
  }

  const geminiKey = envConfig.gemini.apiKey;
  if (geminiKey) {
    providers.push({
      id: "gemini",
      priority: 4,
      provider: new GeminiProvider({
        id: "gemini",
        displayName: "Gemini (env)",
      }),
    });
  }

  const openrouterKey = envConfig.openrouter.apiKey;
  if (openrouterKey) {
    providers.push({
      id: "openrouter",
      priority: 5,
      provider: new OpenRouterProvider({
        id: "openrouter",
        displayName: "OpenRouter (env)",
      }),
    });
  }

  const siliconflowKey = envConfig.siliconflow.apiKey;
  if (siliconflowKey) {
    providers.push({
      id: "siliconflow",
      priority: 6,
      provider: new SiliconFlowProvider({
        id: "siliconflow",
        displayName: "SiliconFlow (env)",
      }),
    });
  }

  const imoleKey = envConfig.imole.apiKey;
  if (imoleKey) {
    providers.push({
      id: "imole",
      priority: 7,
      provider: new ImoleProvider({
        id: "imole",
        displayName: "Imole (env)",
      }),
    });
  }

  return providers;
}

function mergeProviderEntries(dbEntries: ProviderEntry[], envEntries: ProviderEntry[]): ProviderEntry[] {
  const merged: ProviderEntry[] = [];
  const seenIds = new Set<string>();

  for (const entry of [...dbEntries, ...envEntries]) {
    const id = normalizeProviderId(entry.id);
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    merged.push({ ...entry, id });
  }

  return merged.sort((a, b) => a.priority - b.priority);
}

function buildTaskProvidersFromEnv(): Partial<Record<LLMTaskType, string>> {
  const { taskProviders } = getLLMConfig();
  const normalized: Partial<Record<LLMTaskType, string>> = {};

  for (const [task, provider] of Object.entries(taskProviders)) {
    if (provider) {
      normalized[task as LLMTaskType] = normalizeProviderId(provider);
    }
  }

  return normalized;
}

export async function getProviderRegistry(forceRefresh = false): Promise<ProviderRegistry> {
  const now = Date.now();
  if (!forceRefresh && cache && now - cache.at < CACHE_TTL_MS) {
    return cache.value;
  }

  const llmConfig = getLLMConfig();
  const defaultProviderId = normalizeProviderId(llmConfig.defaultProviderId);
  const dbEntries = await loadDbProviders();
  const envEntries = loadEnvProviders();
  const merged = mergeProviderEntries(dbEntries, envEntries);

  const registry: ProviderRegistry = {
    providers: merged.map((entry) => entry.provider),
    defaultProviderId,
    enableRouting: llmConfig.routerEnabled,
    taskProviders: buildTaskProvidersFromEnv(),
  };

  cache = { at: now, value: registry };
  return registry;
}
