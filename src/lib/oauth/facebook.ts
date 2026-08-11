/**
 * Aide à la connexion OAuth Facebook pour publier sur une Page.
 *
 * Flux : Login Facebook -> code d'autorisation -> user token (court) ->
 * user token longue durée -> liste des Pages -> token de Page sélectionnée.
 *
 * Nécessite une app Facebook avec le produit "Facebook Login for Business"
 * (ou Facebook Login) et les permissions :
 *   pages_manage_posts, pages_read_engagement, pages_show_list.
 */

export interface FacebookPage {
  id: string;
  name: string;
  category?: string;
  access_token?: string;
  fan_count?: number;
}

export interface FacebookError {
  message: string;
  type?: string;
  code?: number;
}

export interface FacebookPagesResult {
  ok: boolean;
  pages?: FacebookPage[];
  error?: string;
}

function graphUrl(graphVersion: string, path: string): string {
  return `https://graph.facebook.com/${graphVersion}/${path.replace(/^\//, "")}`;
}

function extractError(payload: unknown): string {
  const value = payload as { error?: FacebookError };
  return value?.error?.message || "Facebook request failed.";
}

export function buildAuthorizeUrl(params: {
  appId: string;
  redirectUri: string;
  state: string;
  graphVersion?: string;
}): string {
  const scopes = [
    "pages_show_list",
    "pages_manage_posts",
    "pages_read_engagement",
  ];
  const query = new URLSearchParams({
    client_id: params.appId,
    redirect_uri: params.redirectUri,
    state: params.state,
    scope: scopes.join(","),
    response_type: "code",
  });
  const version = params.graphVersion || "v23.0";
  return `https://www.facebook.com/${version}/dialog/oauth?${query.toString()}`;
}

/**
 * Échange le code d'autorisation contre un user access token (court).
 */
export async function exchangeCodeForToken(params: {
  appId: string;
  appSecret: string;
  redirectUri: string;
  code: string;
  graphVersion?: string;
}): Promise<{ ok: true; accessToken: string } | { ok: false; error: string }> {
  const query = new URLSearchParams({
    client_id: params.appId,
    client_secret: params.appSecret,
    redirect_uri: params.redirectUri,
    code: params.code,
  });
  const url = `${graphUrl(params.graphVersion || "v23.0", "oauth/access_token")}?${query.toString()}`;

  try {
    const response = await fetch(url);
    const payload = (await response.json().catch(() => ({}))) as {
      access_token?: string;
      error?: FacebookError;
    };
    if (!response.ok || !payload.access_token) {
      return { ok: false, error: extractError(payload) };
    }
    return { ok: true, accessToken: payload.access_token };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Token exchange failed.",
    };
  }
}

/**
 * Convertit un user token court en token longue durée (≈ 60 jours).
 */
export async function exchangeForLongLivedToken(params: {
  appId: string;
  appSecret: string;
  shortToken: string;
  graphVersion?: string;
}): Promise<{ ok: true; accessToken: string; expiresAt?: number } | { ok: false; error: string }> {
  const query = new URLSearchParams({
    grant_type: "fb_exchange_token",
    client_id: params.appId,
    client_secret: params.appSecret,
    fb_exchange_token: params.shortToken,
  });
  const url = `${graphUrl(params.graphVersion || "v23.0", "oauth/access_token")}?${query.toString()}`;

  try {
    const response = await fetch(url);
    const payload = (await response.json().catch(() => ({}))) as {
      access_token?: string;
      expires_in?: number;
      error?: FacebookError;
    };
    if (!response.ok || !payload.access_token) {
      return { ok: false, error: extractError(payload) };
    }
    const expiresAt =
      typeof payload.expires_in === "number"
        ? Date.now() + payload.expires_in * 1000
        : undefined;
    return { ok: true, accessToken: payload.access_token, expiresAt };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Long-lived token exchange failed.",
    };
  }
}

/**
 * Liste les Pages accessibles avec le user token fourni.
 * Chaque Page porte son propre access_token.
 */
export async function fetchUserPages(params: {
  accessToken: string;
  graphVersion?: string;
}): Promise<FacebookPagesResult> {
  const query = new URLSearchParams({
    fields: "id,name,category,fan_count,access_token",
    access_token: params.accessToken,
    limit: "100",
  });
  const url = `${graphUrl(params.graphVersion || "v23.0", "me/accounts")}?${query.toString()}`;

  try {
    const response = await fetch(url);
    const payload = (await response.json().catch(() => ({}))) as {
      data?: FacebookPage[];
      error?: FacebookError;
    };
    if (!response.ok || !payload.data) {
      return { ok: false, error: extractError(payload) };
    }
    return { ok: true, pages: payload.data };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to list Facebook pages.",
    };
  }
}
