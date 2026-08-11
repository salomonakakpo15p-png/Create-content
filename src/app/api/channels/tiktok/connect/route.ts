import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { randomBytes } from "node:crypto";
import { createClient } from "@/utils/supabase/server";
import { getTikTokConfig } from "@/lib/config";
import { buildAuthorizeUrl } from "@/lib/oauth/tiktok";

const STATE_COOKIE = "tiktok_oauth_state";

/**
 * Initie la connexion OAuth TikTok pour une marque.
 *
 * POST /api/channels/tiktok/connect  { brandId }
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

  const tiktok = getTikTokConfig();
  if (!tiktok.clientKey || !tiktok.clientSecret) {
    return NextResponse.json(
      { error: "TikTok OAuth is not configured on the server (TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET)." },
      { status: 500 }
    );
  }

  const origin = tiktok.redirectUri || new URL(request.url).origin;
  const redirectUri = `${origin.replace(/\/$/, "")}/api/channels/tiktok/callback`;

  const state = randomBytes(32).toString("hex");
  cookieStore.set(STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 10 * 60,
  });
  cookieStore.set("tiktok_oauth_brand_id", brandId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 10 * 60,
  });

  const authorizeUrl = buildAuthorizeUrl({
    clientKey: tiktok.clientKey,
    redirectUri,
    state,
  });

  return NextResponse.json({ url: authorizeUrl });
}
