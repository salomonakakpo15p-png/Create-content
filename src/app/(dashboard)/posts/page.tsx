"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { createClient } from "@/utils/supabase/client";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DashboardLayout } from "@/components/dashboard-layout";
import { FileText, Loader2 } from "lucide-react";
import { useI18n } from "@/i18n/provider";

interface ScheduledPost {
  id: string;
  status: string;
  niche: string | null;
  content: string;
  platform: string;
  scheduled_at: string;
  created_at: string;
  brand_id: string;
  brands?: { name: string };
}

function normalizeStatus(status: string): string {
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

export default function PostsPage() {
  const { t } = useI18n();
  const router = useRouter();
  const supabase = createClient();
  const [user, setUser] = useState<any>(null);
  const [posts, setPosts] = useState<ScheduledPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      setUser(user);
    };
    getUser();
  }, [supabase]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  useEffect(() => {
    const fetchPosts = async () => {
      setLoading(true);
      let query = supabase
        .from("scheduled_posts")
        .select("*, brands(name)")
        .order("created_at", { ascending: false });

      if (statusFilter) {
        const mappedStatuses: Record<string, string[]> = {
          pending: ["scheduled", "pending_approval"],
          approved: ["approved", "publishing"],
          published: ["published"],
          rejected: ["failed", "cancelled"],
          draft: ["draft"],
        };
        const filters = mappedStatuses[statusFilter];
        if (filters) {
          query = query.in("status", filters);
        }
      }

      const { data } = await query;
      setPosts(data || []);
      setLoading(false);
    };

    fetchPosts();
  }, [statusFilter, supabase]);

  const statusColors: Record<string, string> = {
    draft: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
    pending: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400",
    approved: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
    published: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
    rejected: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
  };

  const statuses = ["", "draft", "pending", "approved", "published", "rejected"];
  const statusLabels: Record<string, string> = {
    "": t("posts.filters.all"),
    draft: t("posts.filters.draft"),
    pending: t("posts.filters.pending"),
    approved: t("posts.filters.approved"),
    published: t("posts.filters.published"),
    rejected: t("posts.filters.rejected"),
  };

  return (
    <DashboardLayout user={user || { email: "" }} onSignOut={handleSignOut}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">{t("posts.title")}</h1>
          <p className="text-muted-foreground">{t("posts.subtitle")}</p>
        </div>

        <div className="flex gap-2 flex-wrap">
          {statuses.map((s) => (
            <Button
              key={s}
              variant={statusFilter === s || (!statusFilter && !s) ? "default" : "outline"}
              size="sm"
              onClick={() => setStatusFilter(s)}
            >
              {statusLabels[s]}
            </Button>
          ))}
        </div>

        {loading ? (
          <Card>
            <CardContent className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </CardContent>
          </Card>
        ) : !posts || posts.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-12 text-center">
              <FileText className="h-8 w-8 text-muted-foreground mb-2" />
              <h3 className="font-semibold">{t("posts.empty.title")}</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("posts.empty.description")}
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {posts.map((post) => (
              <Link key={post.id} href={`/post/${post.id}`}>
                <Card className="transition-shadow hover:shadow-md cursor-pointer">
                  <CardContent className="flex items-start justify-between gap-4 py-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant="secondary" className={statusColors[normalizeStatus(post.status)]}>
                          {normalizeStatus(post.status)}
                        </Badge>
                        {post.niche && <Badge variant="outline">{post.niche}</Badge>}
                        {post.brands && (
                          <span className="text-sm text-muted-foreground">{post.brands.name}</span>
                        )}
                        <Badge variant="outline" className="text-xs">{post.platform}</Badge>
                      </div>
                      <p className="line-clamp-2 text-sm">{post.content}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {new Date(post.created_at).toLocaleDateString()}
                        {post.scheduled_at && ` \u2022 ${new Date(post.scheduled_at).toLocaleDateString()}`}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
