import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { getTikTokConfig } from "@/lib/config";
import {
  exchangeCodeForToken,
  fetchUserInfo,
} from "@/lib/oauth/tiktok";

const STATE_COOKIE = "tiktok_oauth_state";
const BRAND_COOKIE = "tiktok_oauth_brand_id";

function htmlPage(title: string, message: string, ok: boolean): NextResponse {
  const color = ok ? "#16a34a" : "#dc2626";
  const icon = ok ? "✅" : "⚠️";
  const body = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title} — TakaContent AI</title>
<style>
  body { font-family: system-ui, sans-serif; display: grid; place-items: center; min-height: 100vh; margin: 0; background: #fafafa; color: #171717; }
  main { text-align: center; padding: 2rem; max-width: 28rem; }
  .icon { font-size: 3rem; }
  h1 { font-size: 1.25rem; color: ${color}; }
  p { color: #525252; line-height: 1.5; }
  a { color: #2563eb; }
</style>
</head>
<body>
<main>
  <div class="icon">${icon}</div>
  <h1>${title}</h1>
  <p>${message}</p>
</main>
</body>
</html>`;

  return new NextResponse(body, {
    status: ok ? 200 : 400,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

/**
 * Callback OAuth TikTok.
 *
 * GET /api/channels/tiktok/callback?code=...&state=...
 *
 * Vérifie l'état (CSRF), échange le code contre des tokens, récupère le
 * compte TikTok et l'enregistre directement comme canal de la marque.
 */
export async function GET(request: Request) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return htmlPage("Non connecté", "Veuillez vous connecter puis réessayer.", false);
  }

  const url = new URL(request.url);
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  const error = url.searchParams.get("error") || "";

  if (error) {
    return htmlPage("Connexion annulée", "TikTok a refusé la connexion.", false);
  }

  const savedState = cookieStore.get(STATE_COOKIE)?.value || "";
  if (!state || !savedState || state !== savedState) {
    return htmlPage("Lien invalide", "Le paramètre d'état est invalide ou expiré.", false);
  }

  const brandId = cookieStore.get(BRAND_COOKIE)?.value || "";
  cookieStore.delete(STATE_COOKIE);

  const tiktok = getTikTokConfig();
  if (!tiktok.clientKey || !tiktok.clientSecret) {
    return htmlPage("Configuration manquante", "TikTok OAuth n'est pas configuré côté serveur.", false);
  }

  const origin = tiktok.redirectUri || new URL(request.url).origin;
  const redirectUri = `${origin.replace(/\/$/, "")}/api/channels/tiktok/callback`;

  const exchange = await exchangeCodeForToken({
    clientKey: tiktok.clientKey,
    clientSecret: tiktok.clientSecret,
    redirectUri,
    code,
  });

  if (!exchange.ok) {
    return htmlPage("Échec de la connexion", exchange.error, false);
  }

  const info = await fetchUserInfo({ accessToken: exchange.accessToken });
  if (!info.ok) {
    return htmlPage("Échec de la connexion", info.error, false);
  }

  const { data: brand } = await supabase
    .from("brands")
    .select("id")
    .eq("id", brandId)
    .eq("user_id", user.id)
    .single();

  if (!brand) {
    return htmlPage("Marque introuvable", "La marque sélectionnée est introuvable.", false);
  }

  const openId = info.user.openId || "";
  const displayName = info.user.displayName || "TikTok Account";
  const expiresAt = new Date(exchange.expiresAt).toISOString();

  const payload = {
    brand_id: brandId,
    type: "tiktok",
    name: displayName,
    channel_id: openId,
    token: exchange.accessToken,
    access_token: exchange.accessToken,
    refresh_token: exchange.refreshToken,
    expires_at: expiresAt,
    is_active: true,
    config: {
      account_id: openId,
      purpose: "publishing",
      oauth: "tiktok",
      user_id: user.id,
      display_name: displayName,
      avatar_url: info.user.avatarUrl || null,
    },
  };

  const { data: existing } = await supabase
    .from("channels")
    .select("id")
    .eq("brand_id", brandId)
    .eq("type", "tiktok")
    .eq("channel_id", openId)
    .maybeSingle();

  if (existing?.id) {
    await supabase.from("channels").update(payload).eq("id", existing.id);
  } else {
    await supabase.from("channels").insert(payload);
  }

  cookieStore.delete(BRAND_COOKIE);

  const channelsUrl = `/brand/${encodeURIComponent(brandId)}/channels`;
  return htmlPage(
    "Connexion réussie",
    `Le compte TikTok ${displayName} est connecté. <br/><br/><a href="${channelsUrl}">Retour aux canaux</a>`,
    true
  );
}
