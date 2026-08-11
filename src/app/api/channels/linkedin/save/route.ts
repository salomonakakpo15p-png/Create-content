import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { fetchUserProfile } from "@/lib/oauth/linkedin";

const TOKEN_COOKIE = "li_access_token";
const EXPIRES_COOKIE = "li_access_token_expires";
const BRAND_COOKIE = "li_oauth_brand_id";

/**
 * Enregistre la cible LinkedIn sélectionnée (profil ou organisation) comme
 * canal de publication.
 *
 * POST /api/channels/linkedin/save
 *   body: { target: { type: "person" | "organization"; urn: string; name?: string } }
 *
 * Récupère l'access token stocké en cookie par le callback, vérifie la
 * propriété de la marque, puis insère/met à jour un canal `linkedin`.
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

  const body = (await request.json().catch(() => ({}))) as {
    target?: { type: "person" | "organization"; urn: string; name?: string };
  };
  const target = body.target;

  if (!target || typeof target.urn !== "string" || !target.urn.trim()) {
    return NextResponse.json({ error: "target.urn is required." }, { status: 400 });
  }

  const token = cookieStore.get(TOKEN_COOKIE)?.value || "";
  const brandId = cookieStore.get(BRAND_COOKIE)?.value || "";

  if (!token || !brandId) {
    return NextResponse.json(
      { error: "LinkedIn OAuth session expired. Please connect again." },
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

  const profile = await fetchUserProfile({ accessToken: token });

  const channelId = target.urn.trim();
  const expiresAtRaw = cookieStore.get(EXPIRES_COOKIE)?.value;
  const expiresAt = expiresAtRaw ? new Date(Number(expiresAtRaw)).toISOString() : null;

  const payload = {
    brand_id: brandId,
    type: "linkedin",
    name:
      target.name?.trim() ||
      (target.type === "organization" ? "LinkedIn Page" : "LinkedIn Profile"),
    channel_id: channelId,
    token,
    access_token: token,
    refresh_token: null,
    expires_at: expiresAt,
    is_active: true,
    config: {
      author_urn: channelId,
      target_type: target.type === "organization" ? "organization" : "person",
      purpose: "publishing",
      oauth: "linkedin",
      user_id: user.id,
      ...(profile.ok
        ? {
            profile_name: profile.profile.name,
            profile_email: profile.profile.email,
            profile_picture: profile.profile.picture,
          }
        : {}),
    },
  };

  const { data: existing } = await supabase
    .from("channels")
    .select("id")
    .eq("brand_id", brandId)
    .eq("type", "linkedin")
    .eq("channel_id", channelId)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await supabase.from("channels").update(payload).eq("id", existing.id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  } else {
    const { error } = await supabase.from("channels").insert(payload);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  cookieStore.delete(TOKEN_COOKIE);
  cookieStore.delete(EXPIRES_COOKIE);
  cookieStore.delete(BRAND_COOKIE);

  return NextResponse.json({
    success: true,
    target: {
      type: target.type,
      urn: channelId,
      name: payload.name,
    },
  });
}
