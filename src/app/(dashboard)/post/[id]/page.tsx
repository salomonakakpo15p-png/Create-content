import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import PostDetailClient from "./post-detail-client";

export default async function PostDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const { data: scheduledPost } = await supabase
    .from("scheduled_posts")
    .select("*, brands(name)")
    .eq("id", id)
    .single();

  if (scheduledPost) {
    return <PostDetailClient post={scheduledPost} source="scheduled_posts" />;
  }

  const { data: post } = await supabase
    .from("posts")
    .select("*, brands(name)")
    .eq("id", id)
    .single();

  if (!post) {
    notFound();
  }

  return <PostDetailClient post={post} source="posts" />;
}
