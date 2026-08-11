/**
 * Limites de longueur par plateforme et préréglages de longueur des posts.
 *
 * - `hardLimit` : maximum absolu imposé par la plateforme (caractères).
 * - Préréglages `short` / `medium` / `long` : fourchette cible demandée à
 *   l'IA, toujours bornée par la limite dure de la plateforme.
 * - X : au-delà d'un tweet, le contenu devient un thread (segments séparés
 *   par une ligne `---`, publiés en réponses chaînées).
 */

export type PostLengthPreset = "short" | "medium" | "long";

export interface LengthRange {
  min: number;
  max: number;
}

export interface PlatformLimits {
  /** Maximum absolu de la plateforme (caractères par publication). */
  hardLimit: number;
  presets: Record<PostLengthPreset, LengthRange>;
  /** La plateforme supporte les threads (segments chaînés). */
  supportsThread?: boolean;
}

/** Séparateur de segments d'un thread dans le contenu généré. */
export const THREAD_SEPARATOR = "\n---\n";

/** Marge sous les 280 caractères de X pour la numérotation "n/N ". */
export const X_TWEET_TARGET = 270;

export const PLATFORM_LIMITS: Record<string, PlatformLimits> = {
  x: {
    hardLimit: 280,
    supportsThread: true,
    presets: {
      short: { min: 80, max: 280 },
      // medium/long : threads de 2-3 / 4-6 tweets (~270 c. par tweet)
      medium: { min: 400, max: 800 },
      long: { min: 900, max: 1600 },
    },
  },
  linkedin: {
    hardLimit: 3000,
    presets: {
      short: { min: 300, max: 600 },
      medium: { min: 600, max: 1200 },
      long: { min: 1200, max: 2500 },
    },
  },
  facebook: {
    hardLimit: 63206,
    presets: {
      short: { min: 200, max: 500 },
      medium: { min: 500, max: 1000 },
      long: { min: 1000, max: 2000 },
    },
  },
  instagram: {
    hardLimit: 2200,
    presets: {
      short: { min: 200, max: 500 },
      medium: { min: 500, max: 1000 },
      long: { min: 1000, max: 2000 },
    },
  },
  telegram: {
    hardLimit: 4096,
    presets: {
      short: { min: 200, max: 500 },
      medium: { min: 500, max: 1000 },
      long: { min: 1000, max: 2500 },
    },
  },
};

const DEFAULT_LIMITS: PlatformLimits = {
  hardLimit: 3000,
  presets: {
    short: { min: 300, max: 600 },
    medium: { min: 600, max: 1200 },
    long: { min: 1200, max: 2200 },
  },
};

function normalizePlatformKey(platform: string): string {
  const normalized = platform.trim().toLowerCase();
  return normalized === "twitter" ? "x" : normalized;
}

export function normalizePostLength(value: unknown): PostLengthPreset {
  if (value === "short" || value === "medium" || value === "long") return value;
  return "medium";
}

export function getPlatformLimits(platform: string): PlatformLimits {
  return PLATFORM_LIMITS[normalizePlatformKey(platform)] || DEFAULT_LIMITS;
}

/** Fourchette cible pour une plateforme et un préréglage, bornée au hard limit. */
export function getTargetRange(
  platform: string,
  preset: PostLengthPreset
): LengthRange & { hardLimit: number; isThread: boolean } {
  const limits = getPlatformLimits(platform);
  const range = limits.presets[preset];
  const isThread = Boolean(limits.supportsThread) && range.max > limits.hardLimit;

  return {
    min: Math.min(range.min, limits.hardLimit),
    // Un thread dépasse le hard limit PAR SEGMENT, pas au total.
    max: isThread ? range.max : Math.min(range.max, limits.hardLimit),
    hardLimit: limits.hardLimit,
    isThread,
  };
}

/**
 * Découpe un contenu en segments de thread.
 * Priorité au séparateur explicite `---` ; sinon découpe aux frontières de
 * phrases sous `maxSegmentLength`. Ajoute la numérotation "n/N" si plusieurs
 * segments.
 */
export function splitThread(
  content: string,
  maxSegmentLength: number = X_TWEET_TARGET
): string[] {
  const trimmed = content.trim();
  if (!trimmed) return [];

  let segments = trimmed
    .split(/\n\s*---\s*\n/)
    .map((segment) => segment.trim())
    .filter(Boolean);

  // Pas de séparateurs explicites : découpe par phrases si trop long.
  if (segments.length === 1 && segments[0].length > maxSegmentLength) {
    const sentences = segments[0].match(/[^.!?\n]+[.!?]*\s*/g) || [segments[0]];
    const rebuilt: string[] = [];
    let current = "";

    for (const sentence of sentences) {
      if ((current + sentence).length > maxSegmentLength && current) {
        rebuilt.push(current.trim());
        current = sentence;
      } else {
        current += sentence;
      }
    }
    if (current.trim()) rebuilt.push(current.trim());
    segments = rebuilt;
  }

  // Sécurité : aucun segment ne doit dépasser le hard limit d'un tweet.
  segments = segments.flatMap((segment) => {
    if (segment.length <= 280) return [segment];
    const chunks: string[] = [];
    let rest = segment;
    while (rest.length > 280) {
      const cut = rest.lastIndexOf(" ", 277);
      const index = cut > 100 ? cut : 277;
      chunks.push(`${rest.slice(0, index).trimEnd()}…`);
      rest = rest.slice(index).trim();
    }
    if (rest) chunks.push(rest);
    return chunks;
  });

  if (segments.length <= 1) return segments;

  return segments.map((segment, index) => {
    const prefix = `${index + 1}/${segments.length} `;
    const budget = 280 - prefix.length;
    const body =
      segment.length > budget ? `${segment.slice(0, budget - 1).trimEnd()}…` : segment;
    return `${prefix}${body}`;
  });
}
