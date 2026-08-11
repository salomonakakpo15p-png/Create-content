import { describe, expect, it } from "vitest";
import {
  findChannelForPlatform,
  findValidationChannel,
  getAccessToken,
  getChannelPurpose,
  normalizePlatform,
  type ChannelRecord,
} from "../providers";

function channel(overrides: Partial<ChannelRecord>): ChannelRecord {
  return { id: "c1", brand_id: "b1", type: "telegram", ...overrides };
}

describe("normalizePlatform", () => {
  it("mappe twitter vers x", () => {
    expect(normalizePlatform("twitter")).toBe("x");
    expect(normalizePlatform(" Twitter ")).toBe("x");
  });

  it("normalise casse et espaces", () => {
    expect(normalizePlatform(" LinkedIn ")).toBe("linkedin");
  });
});

describe("getAccessToken", () => {
  it("priorité : access_token > token > config.access_token", () => {
    expect(
      getAccessToken(
        channel({ access_token: "a", token: "t", config: { access_token: "c" } })
      )
    ).toBe("a");
    expect(
      getAccessToken(channel({ token: "t", config: { access_token: "c" } }))
    ).toBe("t");
    expect(getAccessToken(channel({ config: { access_token: "c" } }))).toBe("c");
  });

  it("retourne une chaîne vide sans aucun token", () => {
    expect(getAccessToken(channel({}))).toBe("");
  });
});

describe("findChannelForPlatform", () => {
  it("trouve le canal correspondant en tenant compte de l'alias twitter/x", () => {
    const channels = [
      channel({ id: "tg", type: "telegram" }),
      channel({ id: "tw", type: "twitter" }),
    ];

    expect(findChannelForPlatform(channels, "x")?.id).toBe("tw");
    expect(findChannelForPlatform(channels, "telegram")?.id).toBe("tg");
  });

  it("ignore les canaux inactifs", () => {
    const channels = [channel({ id: "tg", type: "telegram", is_active: false })];
    expect(findChannelForPlatform(channels, "telegram")).toBeUndefined();
  });

  it("ignore les canaux dédiés à la validation pour la publication", () => {
    const channels = [
      channel({ id: "tg-valid", type: "telegram", config: { purpose: "validation" } }),
      channel({ id: "tg-pub", type: "telegram", config: { purpose: "publishing" } }),
    ];
    expect(findChannelForPlatform(channels, "telegram")?.id).toBe("tg-pub");
  });
});

describe("getChannelPurpose", () => {
  it("both par défaut (canaux existants sans purpose)", () => {
    expect(getChannelPurpose(channel({}))).toBe("both");
    expect(getChannelPurpose(channel({ config: { purpose: "invalide" } }))).toBe("both");
  });

  it("lit config.purpose", () => {
    expect(getChannelPurpose(channel({ config: { purpose: "validation" } }))).toBe("validation");
    expect(getChannelPurpose(channel({ config: { purpose: "publishing" } }))).toBe("publishing");
  });
});

describe("findValidationChannel", () => {
  it("préfère un canal Telegram dédié à la validation", () => {
    const channels = [
      channel({ id: "tg-both", type: "telegram", config: { purpose: "both" } }),
      channel({ id: "tg-valid", type: "telegram", config: { purpose: "validation" } }),
    ];
    expect(findValidationChannel(channels)?.id).toBe("tg-valid");
  });

  it("retombe sur un canal Telegram 'both', jamais 'publishing'", () => {
    expect(
      findValidationChannel([
        channel({ id: "tg-both", type: "telegram" }),
        channel({ id: "li", type: "linkedin" }),
      ])?.id
    ).toBe("tg-both");

    expect(
      findValidationChannel([
        channel({ id: "tg-pub", type: "telegram", config: { purpose: "publishing" } }),
      ])
    ).toBeUndefined();
  });

  it("ignore les canaux inactifs", () => {
    expect(
      findValidationChannel([
        channel({ id: "tg", type: "telegram", is_active: false }),
      ])
    ).toBeUndefined();
  });
});
