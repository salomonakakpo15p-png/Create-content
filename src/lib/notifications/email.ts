import { getNotificationsConfig } from "@/lib/config";

/**
 * Emails de validation via Resend (https://resend.com).
 * Best effort : si RESEND_API_KEY n'est pas configurée, l'envoi est
 * simplement ignoré (la validation Telegram et l'app restent disponibles).
 */

export interface ValidationEmailParams {
  to: string;
  brandName: string;
  platform: string;
  scheduledAt: string;
  content: string;
  approveUrl: string;
  rejectUrl: string;
  appUrl: string;
  /** Lien "je publie moi-même" (copie manuelle, pas de publication auto). */
  manualUrl?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function sendValidationEmail(
  params: ValidationEmailParams
): Promise<{ ok: true } | { ok: false; error: string; skipped?: boolean }> {
  const { resendApiKey, resendFromEmail } = getNotificationsConfig();

  if (!resendApiKey) {
    return { ok: false, skipped: true, error: "RESEND_API_KEY not configured." };
  }

  const scheduledDate = new Date(params.scheduledAt);
  const when = Number.isNaN(scheduledDate.getTime())
    ? params.scheduledAt
    : scheduledDate.toLocaleString("fr-FR", {
        weekday: "long",
        day: "2-digit",
        month: "long",
        hour: "2-digit",
        minute: "2-digit",
      });

  const html = `
<div style="font-family: system-ui, sans-serif; max-width: 560px; margin: 0 auto; color: #171717;">
  <h2 style="font-size: 18px;">📢 ${escapeHtml(params.brandName)} — post à valider</h2>
  <p style="color: #525252;">
    Plateforme : <b>${escapeHtml(params.platform)}</b><br />
    Prévu le : <b>${escapeHtml(when)}</b>
  </p>
  <div style="background: #f5f5f5; border-radius: 8px; padding: 16px; white-space: pre-wrap; line-height: 1.6;">${escapeHtml(
    params.content
  )}</div>
  <p style="margin-top: 24px;">
    <a href="${params.approveUrl}" style="background: #16a34a; color: #fff; padding: 10px 20px; border-radius: 6px; text-decoration: none; margin-right: 8px;">✅ Valider</a>
    <a href="${params.rejectUrl}" style="background: #dc2626; color: #fff; padding: 10px 20px; border-radius: 6px; text-decoration: none;">❌ Refuser</a>
  </p>
  <p style="margin-top: 16px;">
    <a href="${params.appUrl}" style="color: #525252;">✏️ Modifier dans l'application</a>
    ${
      params.manualUrl
        ? ` &nbsp;•&nbsp; <a href="${params.manualUrl}" style="color: #525252;">📋 Je publie moi-même</a>`
        : ""
    }
  </p>
</div>`;

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${resendApiKey}`,
      },
      body: JSON.stringify({
        from: resendFromEmail,
        to: [params.to],
        subject: `[${params.brandName}] Post ${params.platform} à valider — ${when}`,
        html,
      }),
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as {
        message?: string;
      };
      return {
        ok: false,
        error: payload.message || `Resend HTTP ${response.status}`,
      };
    }

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Resend request failed.",
    };
  }
}
