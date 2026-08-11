/**
 * Aide à la connexion OAuth TikTok pour publier sur un compte.
 *
 * Flux : Login TikTok -> code d'autorisation -> access token (+ refresh
 * token) -> informations utilisateur.
 *
 * Nécessite une app TikTok avec les scopes :
 *   user.info.basic, video.upload
 */

export interface TikTokUserInfo {
  openId?: string;
  unionId?: string;
  displayName?: string;
  avatarUrl?: string;
}

export function buildAuthorizeUrl(params: {
  clientKey: string;
  redirectUri: string;
  state: string;
}): string {
  const query = new URLSearchParams({
    client_key: params.clientKey,
    scope: "user.info.basic,video.upload",
    response_type: "code",
    redirect_uri: params.redirectUri,
    state: params.state,
  });
  return `https://www.tiktok.com/v2/auth/authorize/?${query.toString()}`;
}

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  refresh_expires_in?: number;
  error?: string;
  error_description?: string;
}

/**
 * Échange le code d'autorisation contre un access token.
 */
export async function exchangeCodeForToken(params: {
  clientKey: string;
  clientSecret: string;
  redirectUri: string;
  code: string;
}): Promise<
  | { ok: true; accessToken: string; refreshToken: string; expiresAt: number }
  | { ok: false; error: string }
> {
  return requestToken({
    ...params,
    grantType: "authorization_code",
  });
}

/**
 * Rafraîchit un access token expiré grâce au refresh token.
 */
export async function refreshAccessToken(params: {
  clientKey: string;
  clientSecret: string;
  refreshToken: string;
}): Promise<
  | { ok: true; accessToken: string; refreshToken: string; expiresAt: number }
  | { ok: false; error: string }
> {
  return requestToken({
    clientKey: params.clientKey,
    clientSecret: params.clientSecret,
    refreshToken: params.refreshToken,
    grantType: "refresh_token",
  });
}

async function requestToken(params: {
  clientKey: string;
  clientSecret: string;
  redirectUri?: string;
  code?: string;
  refreshToken?: string;
  grantType: "authorization_code" | "refresh_token";
}): Promise<
  | { ok: true; accessToken: string; refreshToken: string; expiresAt: number }
  | { ok: false; error: string }
> {
  const body = new URLSearchParams({
    client_key: params.clientKey,
    client_secret: params.clientSecret,
    grant_type: params.grantType,
  });

  if (params.grantType === "authorization_code") {
    body.set("code", params.code || "");
    body.set("redirect_uri", params.redirectUri || "");
  } else {
    body.set("refresh_token", params.refreshToken || "");
  }

  try {
    const response = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });

    const payload = (await response.json().catch(() => ({}))) as TokenResponse;

    if (!response.ok || !payload.access_token || !payload.refresh_token) {
      return {
        ok: false,
        error:
          payload.error_description ||
          payload.error ||
          `TikTok token HTTP ${response.status}`,
      };
    }

    const expiresAt =
      typeof payload.expires_in === "number"
        ? Date.now() + payload.expires_in * 1000
        : Date.now() + 24 * 60 * 60 * 1000;

    return {
      ok: true,
      accessToken: payload.access_token,
      refreshToken: payload.refresh_token,
      expiresAt,
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "TikTok token request failed.",
    };
  }
}

/**
 * Récupère les informations du compte TikTok connecté.
 */
export async function fetchUserInfo(params: {
  accessToken: string;
}): Promise<{ ok: true; user: TikTokUserInfo } | { ok: false; error: string }> {
  const query = new URLSearchParams({
    fields: "open_id,union_id,display_name,avatar_url",
  });
  const url = `https://open.tiktokapis.com/v2/user/info/?${query.toString()}`;

  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
      },
    });

    const payload = (await response.json().catch(() => ({}))) as {
      data?: { user?: TikTokUserInfo };
      error?: { message?: string; code?: string };
    };

    if (!response.ok || !payload.data?.user) {
      return {
        ok: false,
        error: payload.error?.message || `TikTok user info HTTP ${response.status}`,
      };
    }

    return { ok: true, user: payload.data.user };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "TikTok user info request failed.",
    };
  }
}
