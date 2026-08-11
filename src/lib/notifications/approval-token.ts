import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Jetons signés (HMAC-SHA256) pour valider/refuser des posts planifiés
 * depuis un lien externe (Telegram, email) sans session.
 *
 * Le jeton cible soit tous les posts `pending_approval` d'un plan de
 * génération (`plan`), soit un post précis (`pid`), pour un utilisateur
 * et une marque donnés.
 */

/**
 * approve : publication automatique à l'heure prévue.
 * reject  : le post ne sera pas publié.
 * manual  : l'utilisateur copie le texte et publie lui-même ; le post est
 *           marqué publié sans publication automatique.
 */
export type ApprovalAction = "approve" | "reject" | "manual";

export interface ApprovalTokenPayload {
  v: 1;
  /** Action à appliquer. */
  a: ApprovalAction;
  /** user_id propriétaire des posts. */
  uid: string;
  /** brand_id concerné. */
  bid: string;
  /** planId du lot de génération (metadata.planning.planId). */
  plan: string;
  /** Id d'un post précis ; si présent, seul ce post est traité. */
  pid?: string;
  /** Expiration (epoch secondes). */
  exp: number;
}

const DEFAULT_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 jours

function base64UrlEncode(value: string): string {
  return Buffer.from(value, "utf-8").toString("base64url");
}

function base64UrlDecode(value: string): string {
  return Buffer.from(value, "base64url").toString("utf-8");
}

function hmac(data: string, secret: string): string {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

export function signApprovalToken(
  payload: Omit<ApprovalTokenPayload, "v" | "exp"> & { exp?: number },
  secret: string
): string {
  const full: ApprovalTokenPayload = {
    v: 1,
    a: payload.a,
    uid: payload.uid,
    bid: payload.bid,
    plan: payload.plan,
    ...(payload.pid ? { pid: payload.pid } : {}),
    exp: payload.exp ?? Math.floor(Date.now() / 1000) + DEFAULT_TTL_SECONDS,
  };

  const body = base64UrlEncode(JSON.stringify(full));
  return `${body}.${hmac(body, secret)}`;
}

export type VerifyResult =
  | { ok: true; payload: ApprovalTokenPayload }
  | { ok: false; reason: "malformed" | "bad_signature" | "expired" };

export function verifyApprovalToken(token: string, secret: string): VerifyResult {
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, reason: "malformed" };
  }

  const [body, signature] = parts;
  const expected = hmac(body, secret);

  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    signatureBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(signatureBuffer, expectedBuffer)
  ) {
    return { ok: false, reason: "bad_signature" };
  }

  let payload: ApprovalTokenPayload;
  try {
    payload = JSON.parse(base64UrlDecode(body)) as ApprovalTokenPayload;
  } catch {
    return { ok: false, reason: "malformed" };
  }

  if (
    payload.v !== 1 ||
    (payload.a !== "approve" && payload.a !== "reject" && payload.a !== "manual") ||
    typeof payload.uid !== "string" ||
    typeof payload.bid !== "string" ||
    typeof payload.plan !== "string" ||
    (payload.pid !== undefined && typeof payload.pid !== "string") ||
    typeof payload.exp !== "number"
  ) {
    return { ok: false, reason: "malformed" };
  }

  if (payload.exp < Math.floor(Date.now() / 1000)) {
    return { ok: false, reason: "expired" };
  }

  return { ok: true, payload };
}
