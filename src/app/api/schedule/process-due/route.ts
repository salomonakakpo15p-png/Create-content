import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { runPipeline } from "@/lib/agents/orchestrator";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { getAppConfig, getScheduleConfig, getSupabaseConfig } from "@/lib/config";
import { reformatContentForPlatform } from "@/lib/publishing/format";
import { normalizePostLength } from "@/lib/publishing/platform-limits";
import {
  findChannelForPlatform,
  findValidationChannel,
  publishToChannel,
  type ChannelRecord,
} from "@/lib/publishing/providers";
import { signApprovalToken } from "@/lib/notifications/approval-token";
import { sendPostApprovalNotification } from "@/lib/notifications/telegram";
import { sendValidationEmail } from "@/lib/notifications/email";

interface ScheduledPostRecord {
  id: string;
  user_id: string;
  brand_id: string;
  content: string;
  niche: string | null;
  tone: string | null;
  platform: string;
  status: string;
  scheduled_at: string;
  metadata: Record<string, unknown> | null;
}

interface BrandRecord {
  id: string;
  name: string;
  description: string | null;
  audience: string | null;
  niches: string[] | null;
  platforms: string[] | null;
  tone: string | null;
}

function mergeMetadata(
  current: Record<string, unknown> | null,
  patch: Record<string, unknown>
): Record<string, unknown> {
  return {
    ...(current || {}),
    ...patch,
  };
}

function extractPlanning(meta: Record<string, unknown> | null): Record<string, unknown> {
  if (!meta) return {};
  const planning = meta.planning;
  if (planning && typeof planning === "object") {
    return planning as Record<string, unknown>;
  }
  return {};
}

function extractPlanningPlatforms(planning: Record<string, unknown>, fallback: string): string[] {
  const raw = planning.platforms;
  if (!Array.isArray(raw)) return [fallback];

  const values = raw
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .filter(Boolean);

  return values.length > 0 ? values : [fallback];
}

// Vercel Cron appelle en GET avec `Authorization: Bearer $CRON_SECRET`.
export async function GET(request: Request) {
  return POST(request);
}

export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization") || "";
  const bearerSecret = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  const cronSecret = request.headers.get("x-cron-secret") || bearerSecret;
  const expectedCronSecret = getScheduleConfig().cronSecret;
  const supabaseConfig = getSupabaseConfig();
  const hasServiceRole =
    Boolean(supabaseConfig.serviceRoleKey) && Boolean(supabaseConfig.url);
  const isCronRequest =
    Boolean(expectedCronSecret) &&
    cronSecret === expectedCronSecret &&
    hasServiceRole;

  const cookieStore = await cookies();
  const userScopedClient = createClient(cookieStore);

  const {
    data: { user },
  } = await userScopedClient.auth.getUser();

  if (!user && !isCronRequest) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = isCronRequest
    ? createAdminClient(supabaseConfig.url!, supabaseConfig.serviceRoleKey!)
    : userScopedClient;
  const scopedUserId = user?.id || null;

  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  // Les textes sont rédigés et envoyés en validation AVANT l'heure prévue
  // (fenêtre d'anticipation) ; la publication, elle, attend l'heure exacte.
  const { validationLeadHours } = getScheduleConfig();
  const validationDeadlineIso = new Date(
    now + validationLeadHours * 60 * 60 * 1000
  ).toISOString();

  const dueQuery = supabase
    .from("scheduled_posts")
    .select("*")
    .or(
      `and(status.eq.approved,scheduled_at.lte.${nowIso}),and(status.eq.scheduled,scheduled_at.lte.${validationDeadlineIso})`
    )
    .order("scheduled_at", { ascending: true })
    .limit(isCronRequest ? 100 : 30);

  const { data: dueRows, error: dueError } = scopedUserId
    ? await dueQuery.eq("user_id", scopedUserId)
    : await dueQuery;

  if (dueError) {
    return NextResponse.json({ error: dueError.message }, { status: 500 });
  }

  const duePosts = (dueRows || []) as ScheduledPostRecord[];

  if (duePosts.length === 0) {
    return NextResponse.json({ processed: 0, published: 0, failed: 0, sentForValidation: 0 });
  }

  const brandIds = [...new Set(duePosts.map((post) => post.brand_id))];

  const [{ data: brandRows }, { data: channelRows }] = await Promise.all([
    supabase.from("brands").select("*").in("id", brandIds),
    supabase.from("channels").select("*").in("brand_id", brandIds),
  ]);

  const brandsById = new Map<string, BrandRecord>();
  for (const brand of (brandRows || []) as BrandRecord[]) {
    brandsById.set(brand.id, brand);
  }

  const channelsByBrand = new Map<string, ChannelRecord[]>();
  for (const channel of (channelRows || []) as ChannelRecord[]) {
    const list = channelsByBrand.get(channel.brand_id) || [];
    list.push(channel);
    channelsByBrand.set(channel.brand_id, list);
  }

  let published = 0;
  let failed = 0;
  let sentForValidation = 0;

  const origin = getAppConfig().publicUrl || new URL(request.url).origin;
  const totalToValidate = duePosts.filter((post) => post.status === "scheduled").length;
  let validationIndex = 0;

  const userEmailCache = new Map<string, string | null>();
  const resolveUserEmail = async (userId: string): Promise<string | null> => {
    if (userEmailCache.has(userId)) return userEmailCache.get(userId) ?? null;

    let email: string | null = null;
    if (user && user.id === userId) {
      email = user.email || null;
    } else if (isCronRequest) {
      const { data } = await supabase.auth.admin.getUserById(userId);
      email = data?.user?.email || null;
    }

    userEmailCache.set(userId, email);
    return email;
  };

  const crossPostGenerationCache = new Map<
    string,
    {
      baseContent: string;
      generationMeta: Record<string, unknown> | null;
    }
  >();

  for (const post of duePosts) {
    const planning = extractPlanning(post.metadata);
    const generationMode =
      typeof planning.generationMode === "string" ? planning.generationMode : "at_publish";

    // Flux : un post "scheduled" dû est rédigé puis envoyé en validation ;
    // seul un post "approved" (déjà validé) est publié.
    const needsValidation = post.status === "scheduled";

    if (!needsValidation) {
      const markPublishing = supabase
        .from("scheduled_posts")
        .update({ status: "publishing" })
        .eq("id", post.id);

      if (scopedUserId) {
        await markPublishing.eq("user_id", scopedUserId);
      } else {
        await markPublishing;
      }
    }

    let finalContent = post.content;
    let generationMeta: Record<string, unknown> | null = null;

    try {
      const brand = brandsById.get(post.brand_id);
      if (!brand) {
        throw new Error("Brand not found for scheduled post");
      }

      const shouldGenerateNow =
        generationMode === "at_publish" ||
        finalContent.startsWith("[AUTO_GENERATE]");

      if (shouldGenerateNow) {
        const generationLanguage =
          typeof planning.language === "string" && planning.language.trim()
            ? planning.language
            : "fr";
        const postLength = normalizePostLength(planning.postLength);
        const planningPlatforms = extractPlanningPlatforms(planning, post.platform);
        const crossPostGroupId =
          typeof planning.crossPostGroupId === "string" && planning.crossPostGroupId.trim()
            ? planning.crossPostGroupId.trim()
            : post.id;
        const crossPostCacheKey = `${post.user_id}:${crossPostGroupId}`;

        const themedInstructions = [
          typeof planning.theme === "string" ? `Theme: ${planning.theme}` : "",
          typeof planning.postType === "string" ? `Post type: ${planning.postType}` : "",
          typeof planning.angle === "string" ? `Angle: ${planning.angle}` : "",
          typeof planning.objective === "string" ? `Objective: ${planning.objective}` : "",
        ]
          .filter(Boolean)
          .join("\n");

        const cached = crossPostGenerationCache.get(crossPostCacheKey);
        if (cached) {
          generationMeta = cached.generationMeta;
          finalContent = cached.baseContent;
        } else {
          const pipelineResult = await runPipeline(
            {
              brandName: brand.name,
              brandDescription: brand.description || "",
              tone: post.tone || brand.tone || "professional",
              niche: post.niche || (brand.niches?.[0] || "General"),
              audience: brand.audience || "General audience",
              platforms: planningPlatforms,
              language: generationLanguage,
              additionalInstructions: themedInstructions,
              userId: post.user_id,
              postLength,
            },
            1
          );

          finalContent = pipelineResult.posts[0] || finalContent;
          generationMeta = {
            generated_at_publish_time: true,
            generated_at: new Date().toISOString(),
            cross_post_group_id: crossPostGroupId,
            pipeline: {
              strategy: pipelineResult.strategy,
              research: pipelineResult.research,
              visual: pipelineResult.visual,
              quality: pipelineResult.quality,
            },
          };

          crossPostGenerationCache.set(crossPostCacheKey, {
            baseContent: finalContent,
            generationMeta,
          });
        }

        finalContent = await reformatContentForPlatform({
          baseContent: finalContent,
          platform: post.platform,
          language: generationLanguage,
          tone: post.tone || brand.tone || "professional",
          additionalInstructions:
            typeof planning.postType === "string" ? `Post type: ${planning.postType}` : undefined,
          postLength,
        });
      }

      if (needsValidation) {
        validationIndex += 1;

        const markPending = supabase
          .from("scheduled_posts")
          .update({
            content: finalContent,
            status: "pending_approval",
            metadata: mergeMetadata(post.metadata, {
              validation: { sent_at: new Date().toISOString() },
              generation: generationMeta,
            }),
          })
          .eq("id", post.id);

        if (scopedUserId) {
          await markPending.eq("user_id", scopedUserId);
        } else {
          await markPending;
        }

        if (expectedCronSecret) {
          const planId =
            typeof planning.planId === "string" && planning.planId.trim()
              ? planning.planId
              : post.id;
          const approvalUrl = (action: "approve" | "reject" | "manual") =>
            `${origin}/api/approval?token=${signApprovalToken(
              {
                a: action,
                uid: post.user_id,
                bid: post.brand_id,
                plan: planId,
                pid: post.id,
              },
              expectedCronSecret
            )}`;
          const approveUrl = approvalUrl("approve");
          const rejectUrl = approvalUrl("reject");
          const manualUrl = approvalUrl("manual");
          const brandName = brand.name || "Marque";

          const validationChannel = findValidationChannel(
            channelsByBrand.get(post.brand_id) || []
          );
          if (validationChannel) {
            const telegramResult = await sendPostApprovalNotification({
              channel: validationChannel,
              brandName,
              platform: post.platform,
              scheduledAt: post.scheduled_at,
              content: finalContent,
              positionLabel: `${validationIndex}/${totalToValidate}`,
              approveUrl,
              rejectUrl,
              manualUrl,
              editUrl: `${origin}/schedule`,
            });
            if (!telegramResult.ok) {
              console.warn("[ProcessDue] Telegram validation failed:", telegramResult.error);
            }
          }

          const userEmail = await resolveUserEmail(post.user_id);
          if (userEmail) {
            const emailResult = await sendValidationEmail({
              to: userEmail,
              brandName,
              platform: post.platform,
              scheduledAt: post.scheduled_at,
              content: finalContent,
              approveUrl,
              rejectUrl,
              manualUrl,
              appUrl: `${origin}/schedule`,
            });
            if (!emailResult.ok && !emailResult.skipped) {
              console.warn("[ProcessDue] Validation email failed:", emailResult.error);
            }
          }
        }

        sentForValidation += 1;
        continue;
      }

      const targetChannel = findChannelForPlatform(
        channelsByBrand.get(post.brand_id) || [],
        post.platform
      );

      if (!targetChannel) {
        throw new Error(`No active ${post.platform} channel configured`);
      }

      const publishResult = await publishToChannel({
        channel: targetChannel,
        platform: post.platform,
        text: finalContent,
        metadata: post.metadata,
      });

      if (!publishResult.ok) {
        throw new Error(publishResult.error || "Failed to publish scheduled post");
      }

      const markPublished = supabase.from("scheduled_posts").update({
        content: finalContent,
        status: "published",
        metadata: mergeMetadata(post.metadata, {
          publish: {
            published_at: new Date().toISOString(),
            platform: publishResult.platform,
            message_id: publishResult.messageId,
            channel_id: targetChannel.id,
            details: publishResult.details || {},
          },
          generation: generationMeta,
        }),
      }).eq("id", post.id);

      if (scopedUserId) {
        await markPublished.eq("user_id", scopedUserId);
      } else {
        await markPublished;
      }

      await supabase.from("posts").insert({
        brand_id: post.brand_id,
        niche: post.niche,
        content: finalContent,
        status: "published",
        published_at: new Date().toISOString(),
        metadata: {
          source: "scheduled_post",
          scheduled_post_id: post.id,
          platform: publishResult.platform,
          channel_id: targetChannel.id,
          published_message_id: publishResult.messageId,
        },
      });

      await supabase.from("notifications").insert({
        user_id: post.user_id,
        type: "post_published",
        title: "Post published",
        message: `Scheduled post published on ${publishResult.platform}.`,
        data: {
          scheduledPostId: post.id,
          brandId: post.brand_id,
          platform: publishResult.platform,
          channelId: targetChannel.id,
        },
      });

      published += 1;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown publishing error";

      const markFailed = supabase.from("scheduled_posts").update({
        status: "failed",
        metadata: mergeMetadata(post.metadata, {
          last_error: errorMessage,
          failed_at: new Date().toISOString(),
          generation: generationMeta,
        }),
      }).eq("id", post.id);

      if (scopedUserId) {
        await markFailed.eq("user_id", scopedUserId);
      } else {
        await markFailed;
      }

      await supabase.from("notifications").insert({
        user_id: post.user_id,
        type: "system",
        title: "Scheduled publishing failed",
        message: errorMessage,
        data: {
          scheduledPostId: post.id,
          brandId: post.brand_id,
          platform: post.platform,
        },
      });

      failed += 1;
    }
  }

  return NextResponse.json({
    processed: duePosts.length,
    published,
    failed,
    sentForValidation,
  });
}
