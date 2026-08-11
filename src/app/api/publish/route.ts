import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { publishToChannel } from "@/lib/publishing/providers";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { postId, channelId } = body;

  if (!postId || !channelId) {
    return NextResponse.json(
      { error: "postId and channelId are required" },
      { status: 400 }
    );
  }

  const { data: post, error: postError } = await supabase
    .from("posts")
    .select("*, brands(*)")
    .eq("id", postId)
    .single();

  if (postError || !post) {
    return NextResponse.json({ error: "Post not found" }, { status: 404 });
  }

  const { data: channel, error: channelError } = await supabase
    .from("channels")
    .select("*")
    .eq("id", channelId)
    .single();

  if (channelError || !channel) {
    return NextResponse.json(
      { error: "Channel not found" },
      { status: 404 }
    );
  }

  if (channel.brand_id !== post.brand_id) {
    return NextResponse.json(
      { error: "Channel does not belong to this post brand" },
      { status: 400 }
    );
  }

  try {
    const publishResult = await publishToChannel({
      channel,
      platform: channel.type,
      text: post.content,
      metadata:
        (post.metadata as Record<string, unknown> | null | undefined) || {},
    });

    if (!publishResult.ok) {
      return NextResponse.json(
        { error: publishResult.error },
        { status: 500 }
      );
    }

    await supabase
      .from("posts")
      .update({
        status: "published",
        published_at: new Date().toISOString(),
        metadata: {
          ...((post.metadata as Record<string, unknown>) || {}),
          published_to: publishResult.platform,
          published_channel_id: channel.id,
          published_message_id: publishResult.messageId,
          published_details: publishResult.details || {},
        },
      })
      .eq("id", postId);

    return NextResponse.json({
      success: true,
      platform: publishResult.platform,
      messageId: publishResult.messageId,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to publish content" },
      { status: 500 }
    );
  }
}
