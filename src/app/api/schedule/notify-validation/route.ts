import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { getAppConfig, getScheduleConfig } from "@/lib/config";
import { signApprovalToken } from "@/lib/notifications/approval-token";
import { sendPostApprovalNotification } from "@/lib/notifications/telegram";
import { sendValidationEmail } from "@/lib/notifications/email";
import {
  findValidationChannel,
  type ChannelRecord,
} from "@/lib/publishing/providers";

/**
 * Renvoie la notification de validation (Telegram + email) pour un post
 * `pending_approval` — utilisé après une modification pour que
 * l'utilisateur reçoive la nouvelle version avec des liens frais.
 *
 * POST { scheduledPostId }
 */
export async function POST(request: Request) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    scheduledPostId?: string;
  };
  const scheduledPostId = body.scheduledPostId?.trim();

  if (!scheduledPostId) {
    return NextResponse.json({ error: "scheduledPostId is required" }, { status: 400 });
  }

  const { data: post, error } = await supabase
    .from("scheduled_posts")
    .select("*")
    .eq("id", scheduledPostId)
    .eq("user_id", user.id)
    .single();

  if (error || !post) {
    return NextResponse.json({ error: "Scheduled post not found" }, { status: 404 });
  }

  if (post.status !== "pending_approval") {
    return NextResponse.json(
      { sent: false, reason: "Post is not awaiting validation." },
      { status: 200 }
    );
  }

  const secret = getScheduleConfig().cronSecret;
  if (!secret) {
    return NextResponse.json(
      { error: "SCHEDULE_CRON_SECRET is not configured" },
      { status: 500 }
    );
  }

  const [{ data: brand }, { data: channelRows }] = await Promise.all([
    supabase.from("brands").select("name").eq("id", post.brand_id).single(),
    supabase.from("channels").select("*").eq("brand_id", post.brand_id),
  ]);

  const planning =
    (post.metadata?.planning as Record<string, unknown> | undefined) || {};
  const planId =
    typeof planning.planId === "string" && planning.planId.trim()
      ? planning.planId
      : post.id;

  const origin = getAppConfig().publicUrl || new URL(request.url).origin;
  const approvalUrl = (action: "approve" | "reject" | "manual") =>
    `${origin}/api/approval?token=${signApprovalToken(
      { a: action, uid: user.id, bid: post.brand_id, plan: planId, pid: post.id },
      secret
    )}`;

  const brandName = brand?.name || "Marque";
  const approveUrl = approvalUrl("approve");
  const rejectUrl = approvalUrl("reject");
  const manualUrl = approvalUrl("manual");

  let telegramSent = false;
  const validationChannel = findValidationChannel(
    (channelRows || []) as ChannelRecord[]
  );
  if (validationChannel) {
    const telegramResult = await sendPostApprovalNotification({
      channel: validationChannel,
      brandName,
      platform: post.platform,
      scheduledAt: post.scheduled_at,
      content: `✏️ Version modifiée\n\n${post.content}`,
      positionLabel: "modifié",
      approveUrl,
      rejectUrl,
      manualUrl,
      editUrl: `${origin}/schedule`,
    });
    telegramSent = telegramResult.ok;
    if (!telegramResult.ok) {
      console.warn("[NotifyValidation] Telegram failed:", telegramResult.error);
    }
  }

  let emailSent = false;
  if (user.email) {
    const emailResult = await sendValidationEmail({
      to: user.email,
      brandName,
      platform: post.platform,
      scheduledAt: post.scheduled_at,
      content: post.content,
      approveUrl,
      rejectUrl,
      manualUrl,
      appUrl: `${origin}/schedule`,
    });
    emailSent = emailResult.ok;
    if (!emailResult.ok && !emailResult.skipped) {
      console.warn("[NotifyValidation] Email failed:", emailResult.error);
    }
  }

  return NextResponse.json({ sent: telegramSent || emailSent, telegramSent, emailSent });
}
