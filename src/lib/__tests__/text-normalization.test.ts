import { describe, expect, it } from "vitest";
import { normalizeStringList, normalizeText } from "../text-normalization";

describe("normalizeText", () => {
  it("répare le mojibake UTF-8 double-encodé", () => {
    expect(normalizeText("Ã©ducation")).toBe("éducation");
    expect(normalizeText("StratÃ©gie & crÃ©ativitÃ©")).toBe("Stratégie & créativité");
  });

  it("décode les échappements unicode", () => {
    expect(normalizeText("cr\\u00e9ativit\\u00e9")).toBe("créativité");
  });

  it("laisse intact un texte déjà propre", () => {
    expect(normalizeText("Développement web & IA")).toBe("Développement web & IA");
  });

  it("retourne une chaîne vide pour une entrée vide", () => {
    expect(normalizeText("")).toBe("");
  });

  it("supprime les espaces en bordure", () => {
    expect(normalizeText("  bonjour  ")).toBe("bonjour");
  });
});

describe("normalizeStringList", () => {
  it("déduplique sans tenir compte de la casse (fr)", () => {
    expect(normalizeStringList(["IA", "ia", "Business", "business "])).toEqual([
      "IA",
      "Business",
    ]);
  });

  it("écarte les valeurs vides", () => {
    expect(normalizeStringList(["", "  ", "tech"])).toEqual(["tech"]);
  });
});
