import { afterEach, describe, expect, it, vi } from "vitest";
import { getLLMConfig, getScheduleConfig, getSupabaseConfig } from "../config";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getLLMConfig", () => {
  it("ignore les clés placeholder REMPLACER_...", () => {
    vi.stubEnv("DEEPSEEK_API_KEY", "REMPLACER_PAR_TA_CLE_DEEPSEEK");
    vi.stubEnv("OPENROUTER_API_KEY", "remplacer_par_ta_cle");

    const { providers } = getLLMConfig();
    expect(providers.deepseek.apiKey).toBeNull();
    expect(providers.openrouter.apiKey).toBeNull();
  });

  it("ignore les valeurs vides ou espaces", () => {
    vi.stubEnv("GROQ_API_KEY", "   ");

    const { providers } = getLLMConfig();
    expect(providers.groq.apiKey).toBeNull();
  });

  it("conserve les vraies clés en supprimant les espaces", () => {
    vi.stubEnv("GROQ_API_KEY", " gsk_real_key ");

    const { providers } = getLLMConfig();
    expect(providers.groq.apiKey).toBe("gsk_real_key");
  });

  it("imole retombe sur les alias historiques AI_API_KEY / AI_API_BASE_URL", () => {
    vi.stubEnv("IMOLE_API_KEY", "");
    vi.stubEnv("AI_API_KEY", "imole_live_abc");
    vi.stubEnv("AI_API_BASE_URL", "https://api.imole.app/v1");

    const { providers } = getLLMConfig();
    expect(providers.imole.apiKey).toBe("imole_live_abc");
    expect(providers.imole.baseUrl).toBe("https://api.imole.app/v1");
  });

  it("expose le provider par défaut et le routage", () => {
    vi.stubEnv("DEFAULT_LLM", "groq");
    vi.stubEnv("LLM_ROUTER_ENABLED", "true");
    vi.stubEnv("LLM_PROVIDER_CONTENT", "gemini");

    const config = getLLMConfig();
    expect(config.defaultProviderId).toBe("groq");
    expect(config.routerEnabled).toBe(true);
    expect(config.taskProviders.content).toBe("gemini");
    expect(config.taskProviders.fast).toBeNull();
  });

  it("DEFAULT_LLM absent → imole", () => {
    vi.stubEnv("DEFAULT_LLM", "");
    expect(getLLMConfig().defaultProviderId).toBe("imole");
  });
});

describe("getSupabaseConfig", () => {
  it("publishableKey retombe sur NEXT_PUBLIC_SUPABASE_ANON_KEY", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon_key");

    expect(getSupabaseConfig().publishableKey).toBe("anon_key");
  });
});

describe("getScheduleConfig", () => {
  it("expose le secret cron, null si vide", () => {
    vi.stubEnv("SCHEDULE_CRON_SECRET", "s3cret");
    expect(getScheduleConfig().cronSecret).toBe("s3cret");

    vi.stubEnv("SCHEDULE_CRON_SECRET", "");
    expect(getScheduleConfig().cronSecret).toBeNull();
  });

  it("fenêtre d'anticipation : 12h par défaut quand la variable est absente", () => {
    vi.stubEnv("VALIDATION_LEAD_HOURS", "");
    expect(getScheduleConfig().validationLeadHours).toBe(12);
  });

  it("fenêtre d'anticipation : lit la valeur, borne les valeurs invalides", () => {
    vi.stubEnv("VALIDATION_LEAD_HOURS", "6");
    expect(getScheduleConfig().validationLeadHours).toBe(6);

    vi.stubEnv("VALIDATION_LEAD_HOURS", "0");
    expect(getScheduleConfig().validationLeadHours).toBe(0);

    vi.stubEnv("VALIDATION_LEAD_HOURS", "999");
    expect(getScheduleConfig().validationLeadHours).toBe(12);

    vi.stubEnv("VALIDATION_LEAD_HOURS", "abc");
    expect(getScheduleConfig().validationLeadHours).toBe(12);
  });
});
