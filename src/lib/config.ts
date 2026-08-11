/**
 * Configuration centralisée de l'application.
 *
 * Toutes les variables d'environnement sont lues ici, une seule fois,
 * avec normalisation : les valeurs vides ou placeholders
 * ("REMPLACER_PAR_...") sont traitées comme absentes.
 *
 * Voir `.env.example` pour la liste documentée des variables.
 */

/** Normalise une valeur d'env : null si vide ou placeholder. */
function sanitize(raw: string | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value) return null;
  if (/^REMPLACER/i.test(value)) return null;
  return value;
}

export interface LLMProviderEnvConfig {
  apiKey: string | null;
  baseUrl: string | null;
  defaultModel: string | null;
}

function providerConfig(
  apiKey: string | undefined,
  baseUrl: string | undefined,
  defaultModel: string | undefined
): LLMProviderEnvConfig {
  return {
    apiKey: sanitize(apiKey),
    baseUrl: sanitize(baseUrl),
    defaultModel: sanitize(defaultModel),
  };
}

export function getSupabaseConfig() {
  return {
    url: sanitize(process.env.NEXT_PUBLIC_SUPABASE_URL),
    publishableKey:
      sanitize(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
      sanitize(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
    serviceRoleKey: sanitize(process.env.SUPABASE_SERVICE_ROLE_KEY),
  };
}

export function getLLMConfig() {
  return {
    /** Provider par défaut quand aucun routage n'est configuré. */
    defaultProviderId: sanitize(process.env.DEFAULT_LLM) || "imole",
    /** Active le routage par type de tâche (LLM_PROVIDER_*). */
    routerEnabled: process.env.LLM_ROUTER_ENABLED === "true",
    /** Affectation provider par type de tâche (optionnel). */
    taskProviders: {
      fast: sanitize(process.env.LLM_PROVIDER_FAST),
      deep: sanitize(process.env.LLM_PROVIDER_DEEP),
      research: sanitize(process.env.LLM_PROVIDER_RESEARCH),
      review: sanitize(process.env.LLM_PROVIDER_REVIEW),
      planning: sanitize(process.env.LLM_PROVIDER_PLANNING),
      strategy: sanitize(process.env.LLM_PROVIDER_STRATEGY),
      content: sanitize(process.env.LLM_PROVIDER_CONTENT),
    },
    providers: {
      groq: providerConfig(
        process.env.GROQ_API_KEY,
        process.env.GROQ_BASE_URL,
        process.env.GROQ_DEFAULT_MODEL
      ),
      deepseek: providerConfig(
        process.env.DEEPSEEK_API_KEY,
        process.env.DEEPSEEK_BASE_URL,
        process.env.DEEPSEEK_DEFAULT_MODEL
      ),
      openai: providerConfig(
        process.env.OPENAI_API_KEY,
        process.env.OPENAI_BASE_URL,
        process.env.OPENAI_DEFAULT_MODEL
      ),
      gemini: providerConfig(
        process.env.GEMINI_API_KEY,
        process.env.GEMINI_BASE_URL,
        process.env.GEMINI_DEFAULT_MODEL
      ),
      openrouter: providerConfig(
        process.env.OPENROUTER_API_KEY,
        process.env.OPENROUTER_BASE_URL,
        process.env.OPENROUTER_DEFAULT_MODEL
      ),
      siliconflow: providerConfig(
        process.env.SILICONFLOW_API_KEY,
        process.env.SILICONFLOW_BASE_URL,
        process.env.SILICONFLOW_DEFAULT_MODEL
      ),
      imole: {
        apiKey:
          sanitize(process.env.IMOLE_API_KEY) || sanitize(process.env.AI_API_KEY),
        baseUrl:
          sanitize(process.env.IMOLE_BASE_URL) ||
          sanitize(process.env.AI_API_BASE_URL),
        defaultModel:
          sanitize(process.env.IMOLE_DEFAULT_MODEL) ||
          sanitize(process.env.AI_DEFAULT_MODEL),
      } satisfies LLMProviderEnvConfig,
      amd: providerConfig(
        process.env.AMD_API_KEY,
        process.env.AMD_LLM_ENDPOINT,
        process.env.AMD_DEFAULT_MODEL
      ),
    },
  };
}

export function getScheduleConfig() {
  const leadEnv = sanitize(process.env.VALIDATION_LEAD_HOURS);
  const leadRaw = leadEnv === null ? Number.NaN : Number(leadEnv);
  return {
    /** Secret attendu dans l'en-tête `x-cron-secret` pour le mode cron. */
    cronSecret: sanitize(process.env.SCHEDULE_CRON_SECRET),
    /**
     * Anticipation (heures) : les textes des posts du jour sont rédigés et
     * envoyés en validation ce nombre d'heures AVANT l'heure de publication
     * prévue (ex. 12 → un post de 18h est reçu le matin à 6h).
     */
    validationLeadHours:
      Number.isFinite(leadRaw) && leadRaw >= 0 && leadRaw <= 72 ? leadRaw : 12,
  };
}

export function getNotificationsConfig() {
  return {
    /** Clé API Resend pour les emails de validation (optionnel). */
    resendApiKey: sanitize(process.env.RESEND_API_KEY),
    /** Adresse expéditrice des emails (doit être vérifiée chez Resend). */
    resendFromEmail:
      sanitize(process.env.RESEND_FROM_EMAIL) || "TakaContent AI <onboarding@resend.dev>",
  };
}

export function getAppConfig() {
  return {
    /**
     * URL publique de l'application (liens dans les notifications externes).
     * En dev, retombe sur l'origine de la requête si absente.
     */
    publicUrl: sanitize(process.env.NEXT_PUBLIC_APP_URL),
  };
}

export function getFacebookConfig() {
  return {
    /** ID de l'application Facebook (developpeurs.facebook.com). */
    appId: sanitize(process.env.FACEBOOK_APP_ID),
    /** Secret de l'application Facebook. */
    appSecret: sanitize(process.env.FACEBOOK_APP_SECRET),
    /** Version de la Graph API (ex. v23.0). */
    graphVersion: sanitize(process.env.FACEBOOK_GRAPH_VERSION) || "v23.0",
    /** URL de redirection OAuth (callback). */
    redirectUri: sanitize(process.env.FACEBOOK_REDIRECT_URI),
  };
}

export function getTikTokConfig() {
  return {
    /** Client Key de l'app TikTok (developers.tiktok.com). */
    clientKey: sanitize(process.env.TIKTOK_CLIENT_KEY),
    /** Client Secret de l'app TikTok. */
    clientSecret: sanitize(process.env.TIKTOK_CLIENT_SECRET),
    /** URL de redirection OAuth (callback). */
    redirectUri: sanitize(process.env.TIKTOK_REDIRECT_URI),
  };
}

export function getLinkedInConfig() {
  return {
    /** Client ID de l'app LinkedIn (linkedin.com/developers/apps). */
    clientId: sanitize(process.env.LINKEDIN_CLIENT_ID),
    /** Client Secret de l'app LinkedIn. */
    clientSecret: sanitize(process.env.LINKEDIN_CLIENT_SECRET),
    /** URL de redirection OAuth (callback). */
    redirectUri: sanitize(process.env.LINKEDIN_REDIRECT_URI),
    /** Scopes OAuth (openid + publication membre ; w_organization_social réservé à l'API Community Management). */
    scope: sanitize(process.env.LINKEDIN_SCOPE) || "openid profile email w_member_social",
  };
}
