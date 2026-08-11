import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import type { AgentContext, PublishResult } from "./types";
import {
  publishToChannel,
  type ChannelRecord,
} from "@/lib/publishing/providers";

export async function publishingAgent(
  _ctx: AgentContext,
  posts: string[],
  brandId: string
): Promise<PublishResult> {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const { data: channels } = await supabase
    .from("channels")
    .select("*")
    .eq("brand_id", brandId);

  const results: PublishResult = {
    published: false,
    platforms: [],
  };

  if (!channels || channels.length === 0) {
    results.platforms.push({
      name: "none",
      success: false,
      error: "No channels configured",
    });
    return results;
  }

  for (const channel of channels as ChannelRecord[]) {
    for (const post of posts) {
      const publishResult = await publishToChannel({
        channel,
        platform: channel.type,
        text: post,
      });

      results.platforms.push({
        name: publishResult.platform,
        success: publishResult.ok,
        messageId: publishResult.ok ? publishResult.messageId : undefined,
        error: publishResult.ok ? undefined : publishResult.error,
      });
    }
  }

  results.published = results.platforms.some((p) => p.success);
  return results;
}
