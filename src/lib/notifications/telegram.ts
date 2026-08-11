import type { ChannelRecord } from "@/lib/publishing/providers";
import { getAccessToken } from "@/lib/publishing/providers";

/**
 * Envoi de notifications de validation via Telegram.
 *
 * Réutilise le canal Telegram de la marque (table `channels`) : le bot
 * envoie un aperçu des posts en attente avec des boutons Valider/Refuser
 * (liens signés) et un lien vers l'application.
 */

export interface TelegramButton {
  text: string;
  url: string;
}

export interface ApprovalNotificationParams {
  channel: ChannelRecord;
  brandName: string;
  pendingCount: number;
  previewText: string;
  approveUrl: string;
  rejectUrl: string;
  appUrl: string;
}

function readConfigString(channel: ChannelRecord, key: string): string {
  const config = channel.config;
  if (!config || typeof config !== "object" || Array.isArray(config)) return "";
  const raw = (config as Record<string, unknown>)[key];
  return typeof raw === "string" ? raw.trim() : "";
}

function getChatId(channel: ChannelRecord): string {
  const direct = channel.channel_id?.trim();
  if (direct) return direct;
  return readConfigString(channel, "chat_id");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength - 1).trimEnd()}…`;
}

export async function sendTelegramMessage(params: {
  botToken: string;
  chatId: string;
  html: string;
  buttons?: TelegramButton[][];
}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const response = await fetch(
      `https://api.telegram.org/bot${params.botToken}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: params.chatId,
          text: params.html,
          parse_mode: "HTML",
          disable_web_page_preview: true,
          ...(params.buttons
            ? { reply_markup: { inline_keyboard: params.buttons } }
            : {}),
        }),
      }
    );

    const payload = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
    };

    if (!response.ok || !payload.ok) {
      return {
        ok: false,
        error: payload.description || `Telegram HTTP ${response.status}`,
      };
    }

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Telegram request failed.",
    };
  }
}

interface ActionLink {
  emoji: string;
  label: string;
  url: string;
}

/**
 * Envoie un message avec boutons inline ; si Telegram refuse les URLs des
 * boutons (ex. localhost -> "Wrong HTTP URL"), renvoie le message avec les
 * liens en texte.
 */
async function sendWithActionLinks(params: {
  channel: ChannelRecord;
  html: string;
  actions: ActionLink[][];
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const botToken = getAccessToken(params.channel);
  const chatId = getChatId(params.channel);

  if (!botToken) {
    return { ok: false, error: "Telegram token is missing." };
  }
  if (!chatId) {
    return { ok: false, error: "Telegram chat_id/channel_id is missing." };
  }

  const withButtons = await sendTelegramMessage({
    botToken,
    chatId,
    html: params.html,
    buttons: params.actions.map((row) =>
      row.map((action) => ({ text: `${action.emoji} ${action.label}`, url: action.url }))
    ),
  });

  if (withButtons.ok) return withButtons;
  if (!/URL/i.test(withButtons.error)) return withButtons;

  const htmlWithLinks = [
    params.html,
    "",
    ...params.actions.flat().map(
      (action) => `${action.emoji} ${action.label} : ${escapeHtml(action.url)}`
    ),
  ].join("\n");

  return sendTelegramMessage({ botToken, chatId, html: htmlWithLinks });
}

export async function sendApprovalNotification(
  params: ApprovalNotificationParams
): Promise<{ ok: true } | { ok: false; error: string }> {
  const html = [
    `📢 <b>${escapeHtml(params.brandName)}</b> — validation requise`,
    "",
    `${params.pendingCount} post(s) en attente de validation.`,
    "",
    "Aperçu :",
    `<i>${escapeHtml(truncate(params.previewText, 400))}</i>`,
  ].join("\n");

  return sendWithActionLinks({
    channel: params.channel,
    html,
    actions: [
      [
        { emoji: "✅", label: "Tout valider", url: params.approveUrl },
        { emoji: "❌", label: "Tout refuser", url: params.rejectUrl },
      ],
      [{ emoji: "✏️", label: "Ouvrir dans l'app", url: params.appUrl }],
    ],
  });
}

/** Contenu placeholder des posts générés au moment de la publication. */
export function isAutoGeneratePlaceholder(content: string): boolean {
  return content.trim().startsWith("[AUTO_GENERATE]");
}

export interface PostApprovalNotificationParams {
  channel: ChannelRecord;
  brandName: string;
  platform: string;
  scheduledAt: string;
  content: string;
  /** Idée éditoriale, affichée quand le texte n'est pas encore rédigé. */
  theme?: string;
  angle?: string;
  objective?: string;
  /** Position dans le lot, ex. "3/15". */
  positionLabel: string;
  approveUrl: string;
  rejectUrl: string;
  editUrl: string;
  /** Lien "je publie moi-même" (copie manuelle, pas de publication auto). */
  manualUrl?: string;
}

/**
 * Message d'information après création d'un plan : aucun lien de validation,
 * les textes seront envoyés pour validation le jour de leur publication.
 */
export async function sendPlanCreatedNotification(params: {
  channel: ChannelRecord;
  brandName: string;
  total: number;
  startDate: string;
  endDate: string;
  appUrl: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const html = [
    `🗓 <b>${escapeHtml(params.brandName)}</b> — planning créé`,
    "",
    `${params.total} post(s) planifié(s) du ${escapeHtml(params.startDate)} au ${escapeHtml(params.endDate)}.`,
    "",
    "<i>✍️ Chaque texte sera rédigé automatiquement le jour de sa publication, puis envoyé ici (et par email) pour validation avant d'être publié.</i>",
  ].join("\n");

  return sendWithActionLinks({
    channel: params.channel,
    html,
    actions: [[{ emoji: "📅", label: "Voir le calendrier", url: params.appUrl }]],
  });
}

/** Notification de validation pour UN post (mode per_post). */
export async function sendPostApprovalNotification(
  params: PostApprovalNotificationParams
): Promise<{ ok: true } | { ok: false; error: string }> {
  const scheduledDate = new Date(params.scheduledAt);
  const when = Number.isNaN(scheduledDate.getTime())
    ? params.scheduledAt
    : scheduledDate.toLocaleString("fr-FR", {
        weekday: "short",
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });

  const bodyLines = isAutoGeneratePlaceholder(params.content)
    ? [
        params.theme ? `💡 Idée : <b>${escapeHtml(params.theme)}</b>` : "",
        params.angle ? `🎯 Angle : ${escapeHtml(params.angle)}` : "",
        params.objective ? `🏁 Objectif : ${escapeHtml(params.objective)}` : "",
        "",
        "<i>⚙️ Le texte final sera rédigé automatiquement juste avant la publication.</i>",
      ].filter((line, index, list) => line !== "" || list[index - 1] !== "")
    : [escapeHtml(truncate(params.content, 3000))];

  const html = [
    `📢 <b>${escapeHtml(params.brandName)}</b> — post ${escapeHtml(params.positionLabel)} à valider`,
    "",
    `📍 Plateforme : <b>${escapeHtml(params.platform)}</b>`,
    `🕐 Prévu le : <b>${escapeHtml(when)}</b>`,
    "",
    ...bodyLines,
  ].join("\n");

  const actions: ActionLink[][] = [
    [
      { emoji: "✅", label: "Valider", url: params.approveUrl },
      { emoji: "❌", label: "Refuser", url: params.rejectUrl },
    ],
    [{ emoji: "✏️", label: "Modifier dans l'app", url: params.editUrl }],
  ];

  if (params.manualUrl) {
    actions.push([
      { emoji: "📋", label: "Je publie moi-même", url: params.manualUrl },
    ]);
  }

  return sendWithActionLinks({
    channel: params.channel,
    html,
    actions,
  });
}
