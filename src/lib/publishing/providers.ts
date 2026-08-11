import { splitThread } from "./platform-limits";

export type SupportedPlatform =
  | "telegram"
  | "facebook"
  | "instagram"
  | "linkedin"
  | "x"
  | "twitter"
  | "tiktok";

export interface ChannelRecord {
  id: string;
  brand_id: string;
  type: string;
  name?: string | null;
  channel_id?: string | null;
  token?: string | null;
  access_token?: string | null;
  refresh_token?: string | null;
  expires_at?: string | null;
  is_active?: boolean | null;
  config?: Record<string, unknown> | null;
}

export interface PublishPayload {
  channel: ChannelRecord;
  platform: string;
  text: string;
  metadata?: Record<string, unknown> | null;
}

export interface PublishSuccess {
  ok: true;
  platform: SupportedPlatform;
  messageId?: string;
  details?: Record<string, unknown>;
}

export interface PublishFailure {
  ok: false;
  platform: string;
  error: string;
  details?: Record<string, unknown>;
}

export type PublishResult = PublishSuccess | PublishFailure;

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function readConfigString(channel: ChannelRecord, key: string): string {
  const config = asRecord(channel.config);
  const raw = config[key];
  return typeof raw === "string" ? raw.trim() : "";
}

export function normalizePlatform(value: string): SupportedPlatform {
  const normalized = value.trim().toLowerCase();
  if (normalized === "twitter") return "x";
  if (
    normalized === "telegram" ||
    normalized === "facebook" ||
    normalized === "instagram" ||
    normalized === "linkedin" ||
    normalized === "x"
  ) {
    return normalized;
  }
  return normalized as SupportedPlatform;
}

export function getAccessToken(channel: ChannelRecord): string {
  const fromAccessToken = channel.access_token?.trim();
  if (fromAccessToken) return fromAccessToken;

  const fromToken = channel.token?.trim();
  if (fromToken) return fromToken;

  return readConfigString(channel, "access_token");
}

function getTargetId(channel: ChannelRecord, platform: SupportedPlatform): string {
  const direct = channel.channel_id?.trim();
  if (direct) return direct;

  if (platform === "telegram") {
    return readConfigString(channel, "chat_id");
  }

  if (platform === "facebook") {
    return readConfigString(channel, "page_id");
  }

  if (platform === "instagram") {
    return readConfigString(channel, "instagram_user_id");
  }

  if (platform === "linkedin") {
    return readConfigString(channel, "author_urn");
  }

  return readConfigString(channel, "account_id");
}

function getMetadataString(
  metadata: Record<string, unknown> | null | undefined,
  keys: string[]
): string {
  if (!metadata) return "";
  for (const key of keys) {
    const value = metadata[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return "";
}

async function publishToTelegram(
  channel: ChannelRecord,
  text: string
): Promise<PublishResult> {
  const token = getAccessToken(channel);
  const chatId = getTargetId(channel, "telegram");

  if (!token) {
    return { ok: false, platform: "telegram", error: "Telegram token is missing." };
  }

  if (!chatId) {
    return {
      ok: false,
      platform: "telegram",
      error: "Telegram chat_id/channel_id is missing.",
    };
  }

  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
    });

    const payload = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      description?: string;
      result?: { message_id?: number };
    };

    if (!response.ok || !payload.ok) {
      return {
        ok: false,
        platform: "telegram",
        error: payload.description || `Telegram HTTP ${response.status}`,
      };
    }

    return {
      ok: true,
      platform: "telegram",
      messageId: payload.result?.message_id?.toString(),
      details: { chat_id: chatId },
    };
  } catch (error) {
    return {
      ok: false,
      platform: "telegram",
      error: error instanceof Error ? error.message : "Telegram request failed.",
    };
  }
}

async function publishToFacebook(
  channel: ChannelRecord,
  text: string
): Promise<PublishResult> {
  const token = getAccessToken(channel);
  const pageId = getTargetId(channel, "facebook");

  if (!token) {
    return { ok: false, platform: "facebook", error: "Facebook page access token is missing." };
  }

  if (!pageId) {
    return { ok: false, platform: "facebook", error: "Facebook page id is missing." };
  }

  try {
    const body = new URLSearchParams({
      message: text,
      access_token: token,
    });

    const response = await fetch(`https://graph.facebook.com/v23.0/${encodeURIComponent(pageId)}/feed`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });

    const payload = (await response.json().catch(() => ({}))) as {
      id?: string;
      error?: { message?: string };
    };

    if (!response.ok || !payload.id) {
      return {
        ok: false,
        platform: "facebook",
        error: payload.error?.message || `Facebook HTTP ${response.status}`,
      };
    }

    return {
      ok: true,
      platform: "facebook",
      messageId: payload.id,
      details: { page_id: pageId },
    };
  } catch (error) {
    return {
      ok: false,
      platform: "facebook",
      error: error instanceof Error ? error.message : "Facebook request failed.",
    };
  }
}

async function publishToLinkedIn(
  channel: ChannelRecord,
  text: string
): Promise<PublishResult> {
  const token = getAccessToken(channel);
  const authorUrn = getTargetId(channel, "linkedin");

  if (!token) {
    return { ok: false, platform: "linkedin", error: "LinkedIn access token is missing." };
  }

  if (!authorUrn) {
    return { ok: false, platform: "linkedin", error: "LinkedIn author URN is missing." };
  }

  try {
    const payload = {
      author: authorUrn,
      lifecycleState: "PUBLISHED",
      specificContent: {
        "com.linkedin.ugc.ShareContent": {
          shareCommentary: { text },
          shareMediaCategory: "NONE",
        },
      },
      visibility: {
        "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC",
      },
    };

    const response = await fetch("https://api.linkedin.com/v2/ugcPosts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        "X-Restli-Protocol-Version": "2.0.0",
      },
      body: JSON.stringify(payload),
    });

    const raw = (await response.text().catch(() => "")) || "";
    let parsed: { id?: string; message?: string } = {};
    if (raw) {
      try {
        parsed = JSON.parse(raw) as { id?: string; message?: string };
      } catch {
        parsed = {};
      }
    }
    const restliId = response.headers.get("x-restli-id") || undefined;
    const messageId = parsed?.id || restliId;

    if (!response.ok || !messageId) {
      return {
        ok: false,
        platform: "linkedin",
        error: parsed?.message || `LinkedIn HTTP ${response.status}`,
      };
    }

    return {
      ok: true,
      platform: "linkedin",
      messageId,
      details: { author_urn: authorUrn },
    };
  } catch (error) {
    return {
      ok: false,
      platform: "linkedin",
      error: error instanceof Error ? error.message : "LinkedIn request failed.",
    };
  }
}

async function postSingleTweet(
  token: string,
  text: string,
  inReplyToId?: string
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const response = await fetch("https://api.x.com/2/tweets", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      text,
      ...(inReplyToId ? { reply: { in_reply_to_tweet_id: inReplyToId } } : {}),
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    data?: { id?: string };
    errors?: Array<{ message?: string }>;
    detail?: string;
    title?: string;
  };

  const id = payload.data?.id;
  if (!response.ok || !id) {
    return {
      ok: false,
      error:
        payload.errors?.[0]?.message ||
        payload.detail ||
        payload.title ||
        `X HTTP ${response.status}`,
    };
  }

  return { ok: true, id };
}

async function publishToX(
  channel: ChannelRecord,
  text: string
): Promise<PublishResult> {
  const token = getAccessToken(channel);
  if (!token) {
    return { ok: false, platform: "x", error: "X access token is missing." };
  }

  // Contenu multi-segments (séparé par ---) ou trop long pour un tweet :
  // publication en thread (réponses chaînées).
  const segments = splitThread(text);
  if (segments.length === 0) {
    return { ok: false, platform: "x", error: "Empty tweet content." };
  }

  try {
    let firstTweetId: string | undefined;
    let previousTweetId: string | undefined;

    for (const segment of segments) {
      const result = await postSingleTweet(token, segment, previousTweetId);
      if (!result.ok) {
        return {
          ok: false,
          platform: "x",
          error: firstTweetId
            ? `Thread interrupted after tweet ${firstTweetId}: ${result.error}`
            : result.error,
        };
      }
      firstTweetId = firstTweetId || result.id;
      previousTweetId = result.id;
    }

    return {
      ok: true,
      platform: "x",
      messageId: firstTweetId,
      details: segments.length > 1 ? { thread_length: segments.length } : undefined,
    };
  } catch (error) {
    return {
      ok: false,
      platform: "x",
      error: error instanceof Error ? error.message : "X request failed.",
    };
  }
}

async function publishToInstagram(
  channel: ChannelRecord,
  text: string,
  metadata?: Record<string, unknown> | null
): Promise<PublishResult> {
  const token = getAccessToken(channel);
  const instagramUserId = getTargetId(channel, "instagram");

  if (!token) {
    return { ok: false, platform: "instagram", error: "Instagram access token is missing." };
  }

  if (!instagramUserId) {
    return { ok: false, platform: "instagram", error: "Instagram user id is missing." };
  }

  const mediaUrl = getMetadataString(metadata, [
    "media_url",
    "image_url",
    "imageUrl",
    "mediaUrl",
  ]);

  if (!mediaUrl) {
    return {
      ok: false,
      platform: "instagram",
      error:
        "Instagram publishing requires a public image URL in metadata (media_url or image_url).",
    };
  }

  try {
    const createContainerBody = new URLSearchParams({
      image_url: mediaUrl,
      caption: text,
      access_token: token,
    });

    const containerResponse = await fetch(
      `https://graph.facebook.com/v23.0/${encodeURIComponent(instagramUserId)}/media`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: createContainerBody,
      }
    );

    const containerPayload = (await containerResponse.json().catch(() => ({}))) as {
      id?: string;
      error?: { message?: string };
    };

    if (!containerResponse.ok || !containerPayload.id) {
      return {
        ok: false,
        platform: "instagram",
        error: containerPayload.error?.message || `Instagram media HTTP ${containerResponse.status}`,
      };
    }

    const publishBody = new URLSearchParams({
      creation_id: containerPayload.id,
      access_token: token,
    });

    const publishResponse = await fetch(
      `https://graph.facebook.com/v23.0/${encodeURIComponent(instagramUserId)}/media_publish`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: publishBody,
      }
    );

    const publishPayload = (await publishResponse.json().catch(() => ({}))) as {
      id?: string;
      error?: { message?: string };
    };

    if (!publishResponse.ok || !publishPayload.id) {
      return {
        ok: false,
        platform: "instagram",
        error:
          publishPayload.error?.message || `Instagram publish HTTP ${publishResponse.status}`,
      };
    }

    return {
      ok: true,
      platform: "instagram",
      messageId: publishPayload.id,
      details: { instagram_user_id: instagramUserId, container_id: containerPayload.id },
    };
  } catch (error) {
    return {
      ok: false,
      platform: "instagram",
      error: error instanceof Error ? error.message : "Instagram request failed.",
    };
  }
}

export type ChannelPurpose = "publishing" | "validation" | "both";

/**
 * Usage du canal : publication des posts, validation (notifications
 * Valider/Refuser), ou les deux. Stocké dans `config.purpose` ;
 * par défaut "both" pour rester compatible avec les canaux existants.
 */
export function getChannelPurpose(channel: ChannelRecord): ChannelPurpose {
  const raw = readConfigString(channel, "purpose").toLowerCase();
  if (raw === "publishing" || raw === "validation" || raw === "both") {
    return raw;
  }
  return "both";
}

export function findChannelForPlatform(
  channels: ChannelRecord[],
  platform: string
): ChannelRecord | undefined {
  const target = normalizePlatform(platform);
  return channels.find((channel) => {
    if (channel.is_active === false) return false;
    if (getChannelPurpose(channel) === "validation") return false;
    return normalizePlatform(channel.type) === target;
  });
}

/**
 * Canal utilisé pour les notifications de validation (Telegram).
 * Préfère un canal dédié à la validation, sinon un canal "both".
 */
export function findValidationChannel(
  channels: ChannelRecord[]
): ChannelRecord | undefined {
  const telegramChannels = channels.filter((channel) => {
    if (channel.is_active === false) return false;
    return normalizePlatform(channel.type) === "telegram";
  });

  return (
    telegramChannels.find((channel) => getChannelPurpose(channel) === "validation") ||
    telegramChannels.find((channel) => getChannelPurpose(channel) === "both")
  );
}

export async function publishToChannel(payload: PublishPayload): Promise<PublishResult> {
  const platform = normalizePlatform(payload.platform);

  if (payload.channel.is_active === false) {
    return {
      ok: false,
      platform,
      error: "Channel is inactive.",
    };
  }

  if (platform === "telegram") {
    return publishToTelegram(payload.channel, payload.text);
  }

  if (platform === "facebook") {
    return publishToFacebook(payload.channel, payload.text);
  }

  if (platform === "linkedin") {
    return publishToLinkedIn(payload.channel, payload.text);
  }

  if (platform === "instagram") {
    return publishToInstagram(payload.channel, payload.text, payload.metadata);
  }

  if (platform === "x") {
    return publishToX(payload.channel, payload.text);
  }

  if (platform === "tiktok") {
    return {
      ok: false,
      platform,
      error:
        "TikTok publishing requires a video file. Text-only auto-publishing is not supported by the TikTok Content Posting API.",
    };
  }

  return {
    ok: false,
    platform,
    error: `Unsupported platform: ${payload.platform}`,
  };
}
