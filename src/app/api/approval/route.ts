import { NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { getScheduleConfig, getSupabaseConfig } from "@/lib/config";
import { verifyApprovalToken } from "@/lib/notifications/approval-token";

/**
 * Validation/refus de posts planifiés via un lien signé (Telegram, email).
 *
 * GET /api/approval?token=<jeton signé>
 *
 * Le jeton (HMAC, voir `src/lib/notifications/approval-token.ts`) identifie
 * l'utilisateur, la marque et le plan de génération. Tous les posts encore
 * `pending_approval` du plan passent en `approved` ou `cancelled`.
 */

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

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") || "";
  const secret = getScheduleConfig().cronSecret;

  if (!secret) {
    return htmlPage(
      "Configuration manquante",
      "SCHEDULE_CRON_SECRET n'est pas configuré côté serveur.",
      false
    );
  }

  const result = verifyApprovalToken(token, secret);
  if (!result.ok) {
    const messages: Record<typeof result.reason, string> = {
      malformed: "Ce lien de validation est invalide.",
      bad_signature: "Ce lien de validation est invalide.",
      expired: "Ce lien de validation a expiré. Ouvrez l'application pour valider vos posts.",
    };
    return htmlPage("Lien invalide", messages[result.reason], false);
  }

  const supabaseConfig = getSupabaseConfig();
  if (!supabaseConfig.url || !supabaseConfig.serviceRoleKey) {
    return htmlPage(
      "Configuration manquante",
      "La clé service role Supabase n'est pas configurée côté serveur.",
      false
    );
  }

  const supabase = createAdminClient(
    supabaseConfig.url,
    supabaseConfig.serviceRoleKey
  );

  const { a: action, uid, bid, plan, pid } = result.payload;

  // "manual" : l'utilisateur publie lui-même — le post est marqué publié
  // sans publication automatique. Ne s'applique qu'à un post précis.
  if (action === "manual" && !pid) {
    return htmlPage(
      "Lien invalide",
      "La publication manuelle ne s'applique qu'à un post précis.",
      false
    );
  }

  const targetStatus =
    action === "approve" ? "approved" : action === "manual" ? "published" : "cancelled";

  const updatePayload: Record<string, unknown> = { status: targetStatus };

  if (action === "manual" && pid) {
    const { data: existing } = await supabase
      .from("scheduled_posts")
      .select("metadata")
      .eq("id", pid)
      .eq("user_id", uid)
      .single();

    updatePayload.metadata = {
      ...((existing?.metadata as Record<string, unknown> | null) || {}),
      publish: {
        manual: true,
        marked_manual_at: new Date().toISOString(),
      },
    };
  }

  let query = supabase
    .from("scheduled_posts")
    .update(updatePayload)
    .eq("user_id", uid)
    .eq("brand_id", bid)
    .eq("status", "pending_approval");

  query = pid
    ? query.eq("id", pid)
    : query.eq("metadata->planning->>planId", plan);

  const { data, error } = await query.select("id");

  if (error) {
    console.error("[Approval] Update failed:", error.message);
    return htmlPage(
      "Erreur",
      "La mise à jour des posts a échoué. Réessayez ou ouvrez l'application.",
      false
    );
  }

  const count = data?.length || 0;
  if (count === 0) {
    return htmlPage(
      "Rien à faire",
      "Aucun post en attente pour ce plan — ils ont peut-être déjà été traités.",
      true
    );
  }

  const titles: Record<typeof action, string> = {
    approve: "Posts validés",
    reject: "Posts refusés",
    manual: "Publication manuelle",
  };
  const messages: Record<typeof action, string> = {
    approve: `${count} post(s) validé(s). Ils seront publiés automatiquement aux horaires prévus.`,
    reject: `${count} post(s) refusé(s). Ils ne seront pas publiés.`,
    manual:
      "Le post est marqué comme publié manuellement — copiez le texte depuis Telegram, l'email ou l'application, et publiez-le vous-même. Aucune publication automatique n'aura lieu.",
  };

  return htmlPage(titles[action], messages[action], true);
}
