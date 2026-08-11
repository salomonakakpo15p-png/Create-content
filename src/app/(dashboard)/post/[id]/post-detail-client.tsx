"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { updatePostStatus, updatePostContent } from "@/app/actions/post";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { toast } from "sonner";
import {
  ArrowLeft,
  Check,
  X,
  Send,
  Pencil,
  Copy,
  CheckCheck,
} from "lucide-react";
import Link from "next/link";
import { createClient } from "@/utils/supabase/client";
import { DashboardLayout } from "@/components/dashboard-layout";
import { useI18n } from "@/i18n/provider";

interface PostData {
  id: string;
  brand_id: string;
  niche: string | null;
  content: string;
  status: string;
  created_at: string;
  published_at?: string | null;
  metadata?: Record<string, unknown> | null;
  brands?: { name?: string } | null;
}

function displayStatus(status: string): string {
  switch (status) {
    case "scheduled":
    case "pending_approval":
      return "pending";
    case "approved":
    case "publishing":
      return "approved";
    case "published":
      return "published";
    case "failed":
    case "cancelled":
      return "rejected";
    default:
      return status;
  }
}

export default function PostDetailClient({
  post,
  source,
}: {
  post: PostData;
  source: "scheduled_posts" | "posts";
}) {
  const router = useRouter();
  const supabase = createClient();
  const { t } = useI18n();
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState(post.content);
  const [copied, setCopied] = useState(false);
  const [user, setUser] = useState<{ email?: string; full_name?: string } | null>(null);

  const display = displayStatus(post.status);

  useEffect(() => {
    const fetchUser = async () => {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();

      if (!authUser) {
        router.push("/login");
        return;
      }

      setUser({
        email: authUser.email || "",
        full_name: authUser.user_metadata?.full_name || "",
      });
    };

    fetchUser();
  }, [router, supabase]);

  const statusColors: Record<string, string> = {
    draft: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
    pending: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400",
    approved: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
    published: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
    rejected: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
  };

  const getNextStatus = (action: string): string => {
    if (source === "scheduled_posts") {
      switch (action) {
        case "approve": return "approved";
        case "reject": return "cancelled";
        case "publish": return "published";
        case "submit": return "pending_approval";
        default: return action;
      }
    }
    return action;
  };

  const handleStatusUpdate = async (targetStatus: string) => {
    setLoading(true);
    try {
      const next = getNextStatus(targetStatus);
      await updatePostStatus(post.id, next, source);
      toast.success(t("posts.detail.postUpdated"));
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("posts.detail.failedToUpdate"));
    } finally {
      setLoading(false);
    }
  };

  const handleSaveEdit = async () => {
    setLoading(true);
    try {
      await updatePostContent(post.id, editContent, source);
      setEditing(false);
      toast.success(t("posts.detail.postUpdated"));
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("posts.detail.failedToUpdate"));
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(editing ? editContent : post.content);
    setCopied(true);
    toast.success(t("posts.detail.copiedToClipboard"));
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <DashboardLayout user={user} onSignOut={handleSignOut}>
      <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/posts">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold">Post</h1>
            <Badge
              variant="secondary"
              className={statusColors[display]}
            >
              {display}
            </Badge>
            {post.niche && <Badge variant="outline">{post.niche}</Badge>}
            {post.brands?.name && (
              <span className="text-sm text-muted-foreground">{post.brands.name}</span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {t("posts.detail.created")} {new Date(post.created_at).toLocaleDateString()}
          </p>
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>{t("posts.detail.content")}</CardTitle>
          <div className="flex gap-2">
            <Button variant="ghost" size="icon" onClick={handleCopy}>
              {copied ? (
                <CheckCheck className="h-4 w-4 text-green-500" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </Button>
            {display === "draft" && (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setEditing(!editing)}
              >
                <Pencil className="h-4 w-4" />
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {editing ? (
            <div className="space-y-4">
              <Textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                rows={10}
                className="font-mono text-sm"
              />
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setEditing(false);
                    setEditContent(post.content);
                  }}
                >
                  {t("common.cancel")}
                </Button>
                <Button onClick={handleSaveEdit} disabled={loading}>
                  {t("common.save")}
                </Button>
              </div>
            </div>
          ) : (
            <div className="whitespace-pre-wrap text-sm leading-relaxed">
              {post.content}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("posts.detail.actions")}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {display === "draft" && (
              <Button
                onClick={() => handleStatusUpdate("submit")}
                disabled={loading}
              >
                <Send className="mr-2 h-4 w-4" />
                {t("posts.detail.submitForReview")}
              </Button>
            )}
            {display === "pending" && (
              <>
                <Button
                  onClick={() => handleStatusUpdate("approve")}
                  disabled={loading}
                  className="bg-green-600 hover:bg-green-700"
                >
                  <Check className="mr-2 h-4 w-4" />
                  {t("posts.detail.approve")}
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => handleStatusUpdate("reject")}
                  disabled={loading}
                >
                  <X className="mr-2 h-4 w-4" />
                  {t("posts.detail.reject")}
                </Button>
              </>
            )}
            {display === "approved" && (
              <Button
                onClick={() => handleStatusUpdate("publish")}
                disabled={loading}
              >
                <Send className="mr-2 h-4 w-4" />
                {t("posts.detail.publish")}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
      </div>
    </DashboardLayout>
  );
}
