import { describe, expect, it } from "vitest";
import {
  signApprovalToken,
  verifyApprovalToken,
} from "../approval-token";

const SECRET = "test-secret";
const BASE = { a: "approve" as const, uid: "user-1", bid: "brand-1", plan: "plan-1" };

describe("signApprovalToken / verifyApprovalToken", () => {
  it("roundtrip : signe puis vérifie le même payload", () => {
    const token = signApprovalToken(BASE, SECRET);
    const result = verifyApprovalToken(token, SECRET);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.a).toBe("approve");
      expect(result.payload.uid).toBe("user-1");
      expect(result.payload.bid).toBe("brand-1");
      expect(result.payload.plan).toBe("plan-1");
      expect(result.payload.exp).toBeGreaterThan(Math.floor(Date.now() / 1000));
    }
  });

  it("roundtrip avec pid : cible un post précis", () => {
    const token = signApprovalToken({ ...BASE, a: "reject", pid: "post-42" }, SECRET);
    const result = verifyApprovalToken(token, SECRET);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.a).toBe("reject");
      expect(result.payload.pid).toBe("post-42");
    }
  });

  it("accepte l'action manual (publication manuelle)", () => {
    const token = signApprovalToken({ ...BASE, a: "manual", pid: "post-7" }, SECRET);
    const result = verifyApprovalToken(token, SECRET);

    expect(result.ok && result.payload.a).toBe("manual");
  });

  it("sans pid, le payload n'en contient pas", () => {
    const token = signApprovalToken(BASE, SECRET);
    const result = verifyApprovalToken(token, SECRET);

    expect(result.ok && result.payload.pid).toBeUndefined();
  });

  it("rejette un jeton signé avec un autre secret", () => {
    const token = signApprovalToken(BASE, "autre-secret");
    const result = verifyApprovalToken(token, SECRET);

    expect(result).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("rejette un payload altéré", () => {
    const token = signApprovalToken(BASE, SECRET);
    const [, signature] = token.split(".");
    const forgedBody = Buffer.from(
      JSON.stringify({ ...BASE, v: 1, a: "reject", exp: 9999999999 }),
      "utf-8"
    ).toString("base64url");

    const result = verifyApprovalToken(`${forgedBody}.${signature}`, SECRET);
    expect(result).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("rejette un jeton expiré", () => {
    const token = signApprovalToken(
      { ...BASE, exp: Math.floor(Date.now() / 1000) - 60 },
      SECRET
    );

    expect(verifyApprovalToken(token, SECRET)).toEqual({
      ok: false,
      reason: "expired",
    });
  });

  it("rejette les jetons malformés", () => {
    expect(verifyApprovalToken("", SECRET).ok).toBe(false);
    expect(verifyApprovalToken("abc", SECRET).ok).toBe(false);
    expect(verifyApprovalToken("a.b.c", SECRET).ok).toBe(false);
    expect(verifyApprovalToken("notbase64.!!!", SECRET).ok).toBe(false);
  });
});
