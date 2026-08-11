import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { createClient } from "@/utils/supabase/server";
import { getLinkedInConfig } from "@/lib/config";
import { buildAuthorizeUrl } from "@/lib/oauth/linkedin";

const STATE_COOKIE = "li_oauth_state";

/**
 * Initie la connexion OAuth LinkedIn pour une marque.
 *
 * POST /api/channels/linkedin/connect  { brandId }
 *
 * Vérifie que la marque appartient à l'utilisateur connecté, stocke un
 * jeton d'état (CSRF) dans un cookie, puis renvoie l'URL d'autorisation
 * LinkedIn à ouvrir dans le navigateur.
 */
export async function POST(request: Request) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as { brandId?: string };
  const brandId = body.brandId?.trim();

  if (!brandId) {
    return NextResponse.json({ error: "brandId is required." }, { status: 400 });
  }

  const { data: brand } = await supabase
    .from("brands")
    .select("id")
    .eq("id", brandId)
    .eq("user_id", user.id)
    .single();

  if (!brand) {
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  }

  const linkedin = getLinkedInConfig();
  if (!linkedin.clientId || !linkedin.clientSecret) {
    return NextResponse.json(
      { error: "LinkedIn OAuth is not configured on the server (LINKEDIN_CLIENT_ID / LINKEDIN_CLIENT_SECRET)." },
      { status: 500 }
    );
  }

  const origin = linkedin.redirectUri || new URL(request.url).origin;
  const redirectUri = `${origin.replace(/\/$/, "")}/api/channels/linkedin/callback`;

  const state = randomBytes(32).toString("hex");
  cookieStore.set(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 10 * 60,
  });
  cookieStore.set("li_oauth_brand_id", brandId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 10 * 60,
  });

  const authorizeUrl = buildAuthorizeUrl({
    clientId: linkedin.clientId,
    redirectUri,
    state,
    scope: linkedin.scope,
  });

  return NextResponse.json({ url: authorizeUrl });
}
