import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { createClient } from "@/utils/supabase/server";
import { getFacebookConfig } from "@/lib/config";
import { buildAuthorizeUrl } from "@/lib/oauth/facebook";

const STATE_COOKIE = "fb_oauth_state";

/**
 * Initie la connexion OAuth Facebook pour une marque.
 *
 * POST /api/channels/facebook/connect  { brandId }
 *
 * Vérifie que la marque appartient à l'utilisateur connecté, stocke un
 * jeton d'état (CSRF) dans un cookie, puis renvoie l'URL d'autorisation
 * Facebook à ouvrir dans le navigateur.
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

  const facebook = getFacebookConfig();
  if (!facebook.appId || !facebook.appSecret) {
    return NextResponse.json(
      { error: "Facebook OAuth is not configured on the server (FACEBOOK_APP_ID / FACEBOOK_APP_SECRET)." },
      { status: 500 }
    );
  }

  const origin = facebook.redirectUri || new URL(request.url).origin;
  const redirectUri = `${origin.replace(/\/$/, "")}/api/channels/facebook/callback`;

  const state = randomBytes(32).toString("hex");
  cookieStore.set(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 10 * 60,
  });
  cookieStore.set("fb_oauth_brand_id", brandId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 10 * 60,
  });

  const authorizeUrl = buildAuthorizeUrl({
    appId: facebook.appId,
    redirectUri,
    state,
    graphVersion: facebook.graphVersion,
  });

  return NextResponse.json({ url: authorizeUrl });
}
