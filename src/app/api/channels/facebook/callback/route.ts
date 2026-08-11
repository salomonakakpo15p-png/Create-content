import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { getFacebookConfig } from "@/lib/config";
import {
  exchangeCodeForToken,
  exchangeForLongLivedToken,
} from "@/lib/oauth/facebook";

const STATE_COOKIE = "fb_oauth_state";
const USER_TOKEN_COOKIE = "fb_user_token";
const BRAND_COOKIE = "fb_oauth_brand_id";
const EXPIRES_COOKIE = "fb_user_token_expires";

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
 * Callback OAuth Facebook.
 *
 * GET /api/channels/facebook/callback?code=...&state=...
 *
 * Vérifie l'état (CSRF), échange le code contre un user token longue durée,
 * puis redirige vers la page de sélection des Pages Facebook.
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
  const errorDescription = url.searchParams.get("error_description") || "";

  if (error) {
    return htmlPage("Connexion annulée", errorDescription || "Facebook a refusé la connexion.", false);
  }

  const savedState = cookieStore.get(STATE_COOKIE)?.value || "";
  if (!state || !savedState || state !== savedState) {
    return htmlPage("Lien invalide", "Le paramètre d'état est invalide ou expiré.", false);
  }

  const brandId = cookieStore.get(BRAND_COOKIE)?.value || "";
  cookieStore.delete(STATE_COOKIE);

  const facebook = getFacebookConfig();
  if (!facebook.appId || !facebook.appSecret) {
    return htmlPage("Configuration manquante", "Facebook OAuth n'est pas configuré côté serveur.", false);
  }

  const origin = facebook.redirectUri || new URL(request.url).origin;
  const redirectUri = `${origin.replace(/\/$/, "")}/api/channels/facebook/callback`;

  const exchange = await exchangeCodeForToken({
    appId: facebook.appId,
    appSecret: facebook.appSecret,
    redirectUri,
    code,
    graphVersion: facebook.graphVersion,
  });

  if (!exchange.ok) {
    return htmlPage("Échec de la connexion", exchange.error, false);
  }

  const longLived = await exchangeForLongLivedToken({
    appId: facebook.appId,
    appSecret: facebook.appSecret,
    shortToken: exchange.accessToken,
    graphVersion: facebook.graphVersion,
  });

  if (!longLived.ok) {
    return htmlPage("Échec de la connexion", longLived.error, false);
  }

  cookieStore.set(USER_TOKEN_COOKIE, longLived.accessToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 10 * 60,
  });
  if (longLived.expiresAt) {
    cookieStore.set(EXPIRES_COOKIE, String(longLived.expiresAt), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 10 * 60,
    });
  }

  const basePath = brandId ? `/brand/${encodeURIComponent(brandId)}/channels/facebook` : "/channels/facebook";
  return NextResponse.redirect(new URL(basePath, new URL(request.url).origin));
}
