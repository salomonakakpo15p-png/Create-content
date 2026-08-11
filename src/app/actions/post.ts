"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import {
  findChannelForPlatform,
  publishToChannel,
} from "@/lib/publishing/providers";
import { runPipeline } from "@/lib/agents/orchestrator";
import { reformatContentForPlatform } from "@/lib/publishing/format";
import { normalizePostLength } from "@/lib/publishing/platform-limits";

export async function updatePostStatus(
  postId: string,
  status: string,
  source: "scheduled_posts" | "posts" = "posts"
) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const isScheduled = source === "scheduled_posts";

  if (isScheduled && status === "published") {
    return publishScheduledPost(postId, supabase);
  }

  const table = isScheduled ? "scheduled_posts" : "posts";
  const updateData: Record<string, unknown> = { status };

  if (status === "published") {
    updateData.published_at = new Date().toISOString();
  }

  const { error } = await supabase
    .from(table)
    .update(updateData)
    .eq("id", postId);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/posts");
  revalidatePath(`/post/${postId}`);
  revalidatePath("/schedule");
}

async function publishScheduledPost(postId: string, supabase: ReturnType<typeof createClient>) {
  const { data: post, error: postError } = await supabase
    .from("scheduled_posts")
    .select("*")
    .eq("id", postId)
    .single();

  if (postError || !post) {
    throw new Error(postError?.message || "Post not found");
  }

  const { data: channels, error: channelError } = await supabase
    .from("channels")
    .select("*")
    .eq("brand_id", post.brand_id);

  if (channelError) {
    throw new Error(channelError.message);
  }

  const targetChannel = findChannelForPlatform(channels || [], post.platform);

  if (!targetChannel) {
    await supabase
      .from("scheduled_posts")
      .update({
        status: "failed",
        metadata: {
          ...((post.metadata as Record<string, unknown>) || {}),
          last_error: `No active ${post.platform} channel configured`,
          failed_at: new Date().toISOString(),
        },
      })
      .eq("id", postId);

    throw new Error(`No active ${post.platform} channel configured`);
  }

  await supabase
    .from("scheduled_posts")
    .update({ status: "publishing" })
    .eq("id", postId);

  let finalContent = post.content;
  let generationMeta: Record<string, unknown> | null = null;

  if (finalContent.startsWith("[AUTO_GENERATE]")) {
    const planning =
      ((post.metadata as Record<string, unknown> | null)?.planning as Record<string, unknown>) || {};
    const brand = await getBrandForPost(supabase, post.brand_id);
    if (!brand) {
      throw new Error("Brand not found for scheduled post");
    }

    const language =
      typeof planning.language === "string" && planning.language.trim()
        ? planning.language
        : "fr";
    const postLength = normalizePostLength(planning.postLength);
    const planningPlatforms = extractPlanningPlatforms(planning, post.platform);

    const themedInstructions = [
      typeof planning.theme === "string" ? `Theme: ${planning.theme}` : "",
      typeof planning.postType === "string" ? `Post type: ${planning.postType}` : "",
      typeof planning.angle === "string" ? `Angle: ${planning.angle}` : "",
      typeof planning.objective === "string" ? `Objective: ${planning.objective}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const pipelineResult = await runPipeline(
      {
        brandName: brand.name,
        brandDescription: brand.description || "",
        tone: post.tone || brand.tone || "professional",
        niche: post.niche || (brand.niches?.[0] || "General"),
        audience: brand.audience || "General audience",
        platforms: planningPlatforms,
        language,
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
      pipeline: {
        strategy: pipelineResult.strategy,
        research: pipelineResult.research,
        visual: pipelineResult.visual,
        quality: pipelineResult.quality,
      },
    };

    finalContent = await reformatContentForPlatform({
      baseContent: finalContent,
      platform: post.platform,
      language,
      tone: post.tone || brand.tone || "professional",
      additionalInstructions:
        typeof planning.postType === "string" ? `Post type: ${planning.postType}` : undefined,
      postLength,
    });
  }

  const publishResult = await publishToChannel({
    channel: targetChannel,
    platform: post.platform,
    text: finalContent,
    metadata: (post.metadata as Record<string, unknown>) || {},
  });

  if (!publishResult.ok) {
    await supabase
      .from("scheduled_posts")
      .update({
        status: "failed",
        metadata: {
          ...((post.metadata as Record<string, unknown>) || {}),
          last_error: publishResult.error,
          failed_at: new Date().toISOString(),
        },
      })
      .eq("id", postId);

    throw new Error(publishResult.error || "Failed to publish");
  }

  await supabase
    .from("scheduled_posts")
    .update({
      content: finalContent,
      status: "published",
      metadata: {
        ...((post.metadata as Record<string, unknown>) || {}),
        publish: {
          published_at: new Date().toISOString(),
          platform: publishResult.platform,
          message_id: publishResult.messageId,
          channel_id: targetChannel.id,
          details: publishResult.details || {},
          manual: true,
        },
        generation: generationMeta,
      },
    })
    .eq("id", postId);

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

  revalidatePath("/posts");
  revalidatePath(`/post/${postId}`);
  revalidatePath("/schedule");
}

async function getBrandForPost(
  supabase: ReturnType<typeof createClient>,
  brandId: string
): Promise<{ name: string; description: string | null; tone: string | null; audience: string | null; niches: string[] | null } | null> {
  const { data } = await supabase
    .from("brands")
    .select("name, description, tone, audience, niches")
    .eq("id", brandId)
    .single();
  return (data as typeof data) || null;
}

function extractPlanningPlatforms(planning: Record<string, unknown>, fallback: string): string[] {
  const raw = planning.platforms;
  if (!Array.isArray(raw)) return [fallback];
  const values = raw
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .filter(Boolean);
  return values.length > 0 ? values : [fallback];
}

export async function updatePostContent(
  postId: string,
  content: string,
  source: "scheduled_posts" | "posts" = "posts"
) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const table = source === "scheduled_posts" ? "scheduled_posts" : "posts";

  const { error } = await supabase
    .from(table)
    .update({ content })
    .eq("id", postId);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/posts");
  revalidatePath(`/post/${postId}`);
  revalidatePath("/schedule");
}

export async function deletePost(
  postId: string,
  source: "scheduled_posts" | "posts" = "posts"
) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const table = source === "scheduled_posts" ? "scheduled_posts" : "posts";

  const { error } = await supabase.from(table).delete().eq("id", postId);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/posts");
}
