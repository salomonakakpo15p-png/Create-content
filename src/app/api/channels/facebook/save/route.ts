import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { getFacebookConfig } from "@/lib/config";
import { fetchUserPages } from "@/lib/oauth/facebook";

const USER_TOKEN_COOKIE = "fb_user_token";
const EXPIRES_COOKIE = "fb_user_token_expires";
const BRAND_COOKIE = "fb_oauth_brand_id";

/**
 * Enregistre la Page Facebook sélectionnée comme canal de publication.
 *
 * POST /api/channels/facebook/save  { pageId }
 *
 * Récupère l'access token de la Page (via le user token stocké en cookie),
 * vérifie la propriété de la marque, puis insère/met à jour un canal
 * `facebook` pour cette marque.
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

  const body = (await request.json().catch(() => ({}))) as { pageId?: string };
  const pageId = body.pageId?.trim();

  if (!pageId) {
    return NextResponse.json({ error: "pageId is required." }, { status: 400 });
  }

  const token = cookieStore.get(USER_TOKEN_COOKIE)?.value || "";
  const brandId = cookieStore.get(BRAND_COOKIE)?.value || "";

  if (!token || !brandId) {
    return NextResponse.json(
      { error: "Facebook OAuth session expired. Please connect again." },
      { status: 400 }
    );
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
  const result = await fetchUserPages({
    accessToken: token,
    graphVersion: facebook.graphVersion,
  });

  if (!result.ok || !result.pages) {
    return NextResponse.json({ error: result.error || "Failed to list pages." }, { status: 500 });
  }

  const page = result.pages.find((item) => item.id === pageId);

  if (!page) {
    return NextResponse.json({ error: "Page not found in your Facebook account." }, { status: 404 });
  }

  const pageToken = page.access_token;
  if (!pageToken) {
    return NextResponse.json(
      { error: "Facebook did not return an access token for this page." },
      { status: 500 }
    );
  }

  const expiresAtRaw = cookieStore.get(EXPIRES_COOKIE)?.value;
  const expiresAt = expiresAtRaw ? new Date(Number(expiresAtRaw)).toISOString() : null;

  const payload = {
    brand_id: brandId,
    type: "facebook",
    name: page.name,
    channel_id: page.id,
    token: pageToken,
    access_token: pageToken,
    refresh_token: token,
    expires_at: expiresAt,
    is_active: true,
    config: {
      page_id: page.id,
      purpose: "publishing",
      oauth: "facebook",
      user_id: user.id,
    },
  };

  const { data: existing } = await supabase
    .from("channels")
    .select("id")
    .eq("brand_id", brandId)
    .eq("type", "facebook")
    .eq("channel_id", page.id)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await supabase
      .from("channels")
      .update(payload)
      .eq("id", existing.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  } else {
    const { error } = await supabase.from("channels").insert(payload);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  cookieStore.delete(USER_TOKEN_COOKIE);
  cookieStore.delete(EXPIRES_COOKIE);
  cookieStore.delete(BRAND_COOKIE);

  return NextResponse.json({
    success: true,
    page: { id: page.id, name: page.name },
  });
}
