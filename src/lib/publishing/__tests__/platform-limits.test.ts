import { describe, expect, it } from "vitest";
import {
  getTargetRange,
  normalizePostLength,
  splitThread,
} from "../platform-limits";

describe("normalizePostLength", () => {
  it("medium par défaut pour toute valeur invalide", () => {
    expect(normalizePostLength(undefined)).toBe("medium");
    expect(normalizePostLength("géant")).toBe("medium");
    expect(normalizePostLength("short")).toBe("short");
    expect(normalizePostLength("long")).toBe("long");
  });
});

describe("getTargetRange", () => {
  it("borne la fourchette au hard limit de la plateforme", () => {
    const x = getTargetRange("x", "short");
    expect(x.max).toBeLessThanOrEqual(280);
    expect(x.isThread).toBe(false);

    const linkedin = getTargetRange("linkedin", "long");
    expect(linkedin.max).toBeLessThanOrEqual(3000);
  });

  it("X en medium/long devient un thread", () => {
    expect(getTargetRange("x", "medium").isThread).toBe(true);
    expect(getTargetRange("x", "long").isThread).toBe(true);
    expect(getTargetRange("twitter", "long").isThread).toBe(true);
  });

  it("plateforme inconnue : fourchette par défaut", () => {
    const range = getTargetRange("mastodon", "medium");
    expect(range.min).toBeGreaterThan(0);
    expect(range.max).toBeGreaterThan(range.min);
  });
});

describe("splitThread", () => {
  it("un contenu court reste un seul segment sans numérotation", () => {
    expect(splitThread("Un tweet simple.")).toEqual(["Un tweet simple."]);
  });

  it("découpe sur les séparateurs --- et numérote", () => {
    const segments = splitThread("Premier tweet.\n---\nDeuxième tweet.\n---\nTroisième.");
    expect(segments).toHaveLength(3);
    expect(segments[0]).toMatch(/^1\/3 Premier tweet\./);
    expect(segments[2]).toMatch(/^3\/3 Troisième\./);
  });

  it("découpe un texte long sans séparateurs aux frontières de phrases", () => {
    const long = Array.from({ length: 12 }, (_, i) => `Phrase numéro ${i + 1} qui apporte une idée complète au fil.`).join(" ");
    const segments = splitThread(long);
    expect(segments.length).toBeGreaterThan(1);
    for (const segment of segments) {
      expect(segment.length).toBeLessThanOrEqual(280);
    }
    expect(segments[0].startsWith("1/")).toBe(true);
  });

  it("aucun segment ne dépasse jamais 280 caractères", () => {
    const monster = "a".repeat(950);
    for (const segment of splitThread(monster)) {
      expect(segment.length).toBeLessThanOrEqual(280);
    }
  });

  it("contenu vide : aucun segment", () => {
    expect(splitThread("   ")).toEqual([]);
  });
});
