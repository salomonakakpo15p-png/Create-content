import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import {
  fetchUserProfile,
  fetchOrganizations,
  fetchOrganizationName,
} from "@/lib/oauth/linkedin";

const TOKEN_COOKIE = "li_access_token";

/**
 * Liste les cibles de publication disponibles : le profil personnel et les
 * organisations administrées par le membre connecté.
 *
 * GET /api/channels/linkedin/targets
 *
 * Lit l'access token LinkedIn stocké en cookie par le callback OAuth.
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

  const token = cookieStore.get(TOKEN_COOKIE)?.value || "";
  if (!token) {
    return NextResponse.json(
      { error: "LinkedIn OAuth session expired. Please connect again." },
      { status: 400 }
    );
  }

  const profile = await fetchUserProfile({ accessToken: token });
  if (!profile.ok) {
    return NextResponse.json({ error: profile.error }, { status: 500 });
  }

  const organizations: Array<{ urn: string; name: string }> = [];
  const orgsResult = await fetchOrganizations({ accessToken: token });
  if (orgsResult.ok) {
    // Le nom est récupéré séparément (best effort, les URN seules ne
    // suffisent pas pour afficher la page d'entreprise).
    for (const org of orgsResult.organizations.slice(0, 20)) {
      const name = await fetchOrganizationName(token, org.urn);
      organizations.push({
        urn: org.urn,
        name: name || org.urn,
      });
    }
  }

  return NextResponse.json({
    profile: {
      urn: `urn:li:person:${profile.profile.sub}`,
      name: profile.profile.name || "Mon profil LinkedIn",
      picture: profile.profile.picture || null,
    },
    organizations,
  });
}
