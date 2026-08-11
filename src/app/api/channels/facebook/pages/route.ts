import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { getFacebookConfig } from "@/lib/config";
import { fetchUserPages } from "@/lib/oauth/facebook";

const USER_TOKEN_COOKIE = "fb_user_token";
const BRAND_COOKIE = "fb_oauth_brand_id";

/**
 * Liste les Pages Facebook disponibles après connexion OAuth.
 *
 * GET /api/channels/facebook/pages
 *
 * Retourne les Pages (sans leurs access tokens) pour permettre à
 * l'utilisateur d'en choisir une.
 */
export async function GET() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const token = cookieStore.get(USER_TOKEN_COOKIE)?.value || "";
  const brandId = cookieStore.get(BRAND_COOKIE)?.value || "";

  if (!token) {
    return NextResponse.json(
      { error: "Facebook OAuth session expired. Please connect again." },
      { status: 400 }
    );
  }

  const facebook = getFacebookConfig();
  const result = await fetchUserPages({
    accessToken: token,
    graphVersion: facebook.graphVersion,
  });

  if (!result.ok || !result.pages) {
    return NextResponse.json({ error: result.error || "Failed to list pages." }, { status: 500 });
  }

  const { data: existing } = await supabase
    .from("channels")
    .select("channel_id")
    .eq("brand_id", brandId)
    .eq("type", "facebook");

  const connectedIds = new Set((existing || []).map((channel) => channel.channel_id));

  return NextResponse.json({
    brandId,
    pages: result.pages.map((page) => ({
      id: page.id,
      name: page.name,
      category: page.category || null,
      fan_count: page.fan_count ?? 0,
      connected: connectedIds.has(page.id),
    })),
  });
}
