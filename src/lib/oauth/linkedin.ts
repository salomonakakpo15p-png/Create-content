/**
 * Aide à la connexion OAuth LinkedIn pour publier sur un profil ou une
 * page d'entreprise.
 *
 * Flux : Login LinkedIn -> code d'autorisation -> access token (~60 jours)
 * -> informations du profil (OpenID) -> organisations administrées.
 *
 * Nécessite une app LinkedIn (https://www.linkedin.com/developers/apps/)
 * avec les produits "Sign In with LinkedIn" et "Share on LinkedIn" et les
 * scopes :
 *   openid, profile, email, w_member_social, w_organization_social
 */

export interface LinkedInProfile {
  /** Identifiant numérique OpenID (sub). */
  sub: string;
  name?: string;
  email?: string;
  picture?: string;
}

export interface LinkedInOrganization {
  /** URN de l'organisation (ex. urn:li:organization:123456). */
  urn: string;
  name?: string;
  role?: string;
}

export const DEFAULT_LINKEDIN_SCOPES = "openid profile email w_member_social";

export function buildAuthorizeUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  scope?: string;
}): string {
  const scopes = params.scope?.trim() || DEFAULT_LINKEDIN_SCOPES;
  const query = new URLSearchParams({
    response_type: "code",
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    scope: scopes,
    state: params.state,
  });
  return `https://www.linkedin.com/oauth/v2/authorization?${query.toString()}`;
}

/**
 * Échange le code d'autorisation contre un access token (~60 jours).
 */
export async function exchangeCodeForToken(params: {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  code: string;
}): Promise<
  | { ok: true; accessToken: string; expiresAt: number }
  | { ok: false; error: string }
> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: params.code,
    redirect_uri: params.redirectUri,
    client_id: params.clientId,
    client_secret: params.clientSecret,
  });

  try {
    const response = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });

    const payload = (await response.json().catch(() => ({}))) as {
      access_token?: string;
      expires_in?: number;
      error?: string;
      error_description?: string;
    };

    if (!response.ok || !payload.access_token) {
      return {
        ok: false,
        error:
          payload.error_description ||
          payload.error ||
          `LinkedIn token HTTP ${response.status}`,
      };
    }

    const expiresAt =
      typeof payload.expires_in === "number"
        ? Date.now() + payload.expires_in * 1000
        : Date.now() + 60 * 24 * 60 * 60 * 1000;

    return { ok: true, accessToken: payload.access_token, expiresAt };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "LinkedIn token exchange failed.",
    };
  }
}

/**
 * Récupère le profil du membre connecté (OpenID userinfo).
 * L'URN personne est `urn:li:person:<sub>`.
 */
export async function fetchUserProfile(params: {
  accessToken: string;
}): Promise<{ ok: true; profile: LinkedInProfile } | { ok: false; error: string }> {
  try {
    const response = await fetch("https://api.linkedin.com/v2/userinfo", {
      headers: { Authorization: `Bearer ${params.accessToken}` },
    });

    const payload = (await response.json().catch(() => ({}))) as {
      sub?: string;
      name?: string;
      email?: string;
      picture?: string;
      error?: { message?: string };
    };

    if (!response.ok || !payload.sub) {
      return {
        ok: false,
        error: payload.error?.message || `LinkedIn userinfo HTTP ${response.status}`,
      };
    }

    return {
      ok: true,
      profile: {
        sub: payload.sub,
        name: payload.name,
        email: payload.email,
        picture: payload.picture,
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "LinkedIn profile request failed.",
    };
  }
}

/**
 * Liste les organisations pour lesquelles le membre est administrateur.
 * Retourne une liste vide si le scope w_organization_social manque plutôt
 * que de bloquer la connexion (le profil personnel reste utilisable).
 */
export async function fetchOrganizations(params: {
  accessToken: string;
}): Promise<
  | { ok: true; organizations: LinkedInOrganization[] }
  | { ok: false; error: string }
> {
  const url =
    "https://api.linkedin.com/v2/organizationalEntityAcls?q=roleAssignee&role=ADMINISTRATOR&count=100";

  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        "X-Restli-Protocol-Version": "2.0.0",
      },
    });

    const payload = (await response.json().catch(() => ({}))) as {
      elements?: Array<{ organizationalTarget?: string; role?: string }>;
      message?: string;
    };

    if (!response.ok) {
      return { ok: false, error: payload.message || `LinkedIn organizations HTTP ${response.status}` };
    }

    const organizations = (payload.elements || [])
      .map((item) => ({
        urn: item.organizationalTarget || "",
        role: item.role,
      }))
      .filter((item) => item.urn.length > 0);

    return { ok: true, organizations };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "LinkedIn organizations request failed.",
    };
  }
}

/**
 * Récupère le nom localisé d'une organisation (best effort).
 */
export async function fetchOrganizationName(
  accessToken: string,
  urn: string
): Promise<string | null> {
  const orgId = urn.split(":").pop();
  if (!orgId) return null;

  try {
    const response = await fetch(
      `https://api.linkedin.com/v2/organizations/${encodeURIComponent(orgId)}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "X-Restli-Protocol-Version": "2.0.0",
        },
      }
    );

    const payload = (await response.json().catch(() => ({}))) as {
      localizedName?: string;
    };

    return typeof payload.localizedName === "string" && payload.localizedName.trim()
      ? payload.localizedName.trim()
      : null;
  } catch {
    return null;
  }
}
