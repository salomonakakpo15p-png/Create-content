"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { createClient } from "@/utils/supabase/client";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { DashboardLayout } from "@/components/dashboard-layout";
import {
  Plus,
  Sparkles,
  Check,
  Coins,
  Zap,
  FileText,
  Target,
  ArrowRight,
  User,
  X,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";

interface CompletionData {
  profile: number;
  tasks: number;
  details: {
    hasName: boolean;
    hasCompany: boolean;
    hasRole: boolean;
    hasBrand: boolean;
    hasNiches: boolean;
    hasPlatforms: boolean;
    hasSocialLinks: boolean;
    hasGeneratedPost: boolean;
    hasApprovedPost: boolean;
    hasPublishedPost: boolean;
  };
}

type DashboardBrand = {
  id: string;
  name: string;
  description?: string | null;
  social_links?: unknown[] | null;
  niches?: string[] | null;
  platforms?: string[] | null;
};

type DashboardPost = {
  id: string;
  status: string;
  content: string;
  brands?: { name?: string | null } | null;
};

export default function DashboardPage() {
  const { t } = useI18n();
  const router = useRouter();
  const supabase = createClient();
  const [user, setUser] = useState<any>(null);
  const [brands, setBrands] = useState<DashboardBrand[]>([]);
  const [recentPosts, setRecentPosts] = useState<DashboardPost[]>([]);
  const [stats, setStats] = useState({ total: 0, draft: 0, pending: 0, approved: 0, published: 0 });
  const [loading, setLoading] = useState(true);
  const [cauris, setCauris] = useState(0);
  const [dismissedPanels, setDismissedPanels] = useState<{ profile: boolean; tasks: boolean }>({
    profile: false,
    tasks: false,
  });
  const [completion, setCompletion] = useState<CompletionData>({
    profile: 0,
    tasks: 0,
    details: {
      hasName: false,
      hasCompany: false,
      hasRole: false,
      hasBrand: false,
      hasNiches: false,
      hasPlatforms: false,
      hasSocialLinks: false,
      hasGeneratedPost: false,
      hasApprovedPost: false,
      hasPublishedPost: false,
    },
  });

  useEffect(() => {
    const saved = localStorage.getItem("dashboard_dismissed_panels");
    if (saved) {
      try {
        setDismissedPanels(JSON.parse(saved));
      } catch {}
    }
  }, []);

  const dismissPanel = (panel: "profile" | "tasks") => {
    const updated = { ...dismissedPanels, [panel]: true };
    setDismissedPanels(updated);
    localStorage.setItem("dashboard_dismissed_panels", JSON.stringify(updated));
  };

  const showProfilePanel = completion.profile < 100 || !dismissedPanels.profile;
  const showTasksPanel = completion.tasks < 100 || !dismissedPanels.tasks;
  const showCompletionSection = showProfilePanel || showTasksPanel;

  useEffect(() => {
    const fetchData = async () => {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser) return;

      if (!authUser.user_metadata?.onboarding_completed) {
        router.push("/onboarding");
        return;
      }

      setUser({
        email: authUser.email || "",
        full_name: authUser.user_metadata?.full_name || "",
      });

      const [brandsRes, postsRes, scheduledRes, statsRes] = await Promise.all([
        supabase.from("brands").select("*").order("created_at", { ascending: false }),
        supabase.from("posts").select("*, brands(name)").order("created_at", { ascending: false }).limit(5),
        supabase.from("scheduled_posts").select("*, brands(name)").order("created_at", { ascending: false }).limit(5),
        supabase.from("scheduled_posts").select("status"),
      ]);

      const brandsData = brandsRes.data || [];
      const scheduledData = scheduledRes.data || [];
      const postStats = statsRes.data || [];

      const mergedPosts = [...(postsRes.data || []), ...scheduledData]
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 5);

      setBrands(brandsData);
      setRecentPosts(mergedPosts);

      const statMap: Record<string, number> = {};
      for (const p of postStats) {
        const key = ["scheduled", "pending_approval"].includes(p.status)
          ? "pending"
          : ["approved", "publishing"].includes(p.status)
            ? "approved"
            : ["failed", "cancelled"].includes(p.status)
              ? "rejected"
              : p.status;
        statMap[key] = (statMap[key] || 0) + 1;
      }

      setStats({
        total: postStats.length,
        draft: statMap["draft"] || 0,
        pending: statMap["pending"] || 0,
        approved: statMap["approved"] || 0,
        published: statMap["published"] || 0,
      });

      const hasSocialLinks = brandsData.some((b) => b.social_links?.length > 0);
      
      const profileChecks = [
        !!authUser.user_metadata?.full_name,
        !!authUser.user_metadata?.company,
        !!authUser.user_metadata?.role,
      ];
      const profileScore = Math.round((profileChecks.filter(Boolean).length / 3) * 100);

      const taskChecks = [
        brandsData.length > 0,
        brandsData.some((b) => b.niches?.length > 0),
        brandsData.some((b) => b.platforms?.length > 0),
        hasSocialLinks,
        postStats.length > 0,
        postStats.some((p) => p.status === "approved"),
        postStats.some((p) => p.status === "published"),
      ];
      const tasksScore = Math.round((taskChecks.filter(Boolean).length / 7) * 100);

      setCompletion({
        profile: profileScore,
        tasks: tasksScore,
        details: {
          hasName: profileChecks[0],
          hasCompany: profileChecks[1],
          hasRole: profileChecks[2],
          hasBrand: brandsData.length > 0,
          hasNiches: brandsData.some((b) => b.niches?.length > 0),
          hasPlatforms: brandsData.some((b) => b.platforms?.length > 0),
          hasSocialLinks,
          hasGeneratedPost: postStats.length > 0,
          hasApprovedPost: postStats.some((p) => p.status === "approved"),
          hasPublishedPost: postStats.some((p) => p.status === "published"),
        },
      });

      const { data: credits } = await supabase
        .from("credits")
        .select("balance")
        .eq("user_id", authUser.id)
        .single();
      setCauris(credits?.balance || 0);

      setLoading(false);
    };
    fetchData();
  }, [supabase, router]);

  const statusColors: Record<string, string> = {
    draft: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
    pending: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400",
    approved: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
    published: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
    rejected: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
  };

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

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <DashboardLayout user={user || { email: "" }} onSignOut={handleSignOut}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold">{t("dashboard.title")}</h1>
            <p className="text-muted-foreground">{t("dashboard.subtitle")}</p>
          </div>
          <Button asChild>
            <Link href="/brand/new">
              <Plus className="mr-2 h-4 w-4" />
              {t("nav.newBrand")}
            </Link>
          </Button>
        </div>

        {/* Completion Gauges */}
        {showCompletionSection && (
          <div className="grid gap-4 md:grid-cols-2">
          {showProfilePanel && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <User className="h-4 w-4 text-blue-500" />
                {t('dashboard.completion.profileCompleted')}
                {completion.profile === 100 && (
                  <button
                    onClick={() => dismissPanel("profile")}
                    className="ml-auto text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-3xl font-bold">{completion.profile}%</span>
                <Badge variant={completion.profile === 100 ? "default" : "secondary"}>
                  {completion.profile === 100 ? t('common.terminated') : t('common.inProgress')}
                </Badge>
              </div>
              <Progress value={completion.profile} className="h-2" />
              <div className="space-y-2 text-sm">
                {[
                  { label: t('dashboard.completion.displayName'), done: completion.details.hasName },
                  { label: t('dashboard.completion.company'), done: completion.details.hasCompany },
                  { label: t('dashboard.completion.role'), done: completion.details.hasRole },
                ].map((item) => (
                  <div key={item.label} className="flex items-center gap-2">
                    {item.done ? (
                      <Check className="h-4 w-4 text-green-500" />
                    ) : (
                      <div className="h-4 w-4 rounded-full border-2 border-muted" />
                    )}
                    <span className={item.done ? "text-muted-foreground line-through" : ""}>
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>
              {completion.profile < 100 && (
                <Button variant="outline" size="sm" asChild className="w-full">
                  <Link href="/settings">
                    {t('dashboard.completion.completeProfile')}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              )}
            </CardContent>
          </Card>
          )}

          {showTasksPanel && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Target className="h-4 w-4 text-green-500" />
                {t('dashboard.completion.tasksCompleted')}
                {completion.tasks === 100 && (
                  <button
                    onClick={() => dismissPanel("tasks")}
                    className="ml-auto text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-3xl font-bold">{completion.tasks}%</span>
                <Badge variant={completion.tasks === 100 ? "default" : "secondary"}>
                  {completion.tasks === 100 ? t('common.terminated') : t('common.inProgress')}
                </Badge>
              </div>
              <Progress value={completion.tasks} className="h-2" />
              <div className="space-y-2 text-sm">
                {[
                  { label: t('dashboard.completion.createBrand'), done: completion.details.hasBrand },
                  { label: t('dashboard.completion.defineNiches'), done: completion.details.hasNiches },
                  { label: t('dashboard.completion.choosePlatforms'), done: completion.details.hasPlatforms },
                  { label: t('dashboard.completion.addSocialLinks'), done: completion.details.hasSocialLinks },
                  { label: t('dashboard.completion.generateContent'), done: completion.details.hasGeneratedPost },
                  { label: t('dashboard.completion.approvePost'), done: completion.details.hasApprovedPost },
                  { label: t('dashboard.completion.publishPost'), done: completion.details.hasPublishedPost },
                ].map((item) => (
                  <div key={item.label} className="flex items-center gap-2">
                    {item.done ? (
                      <Check className="h-4 w-4 text-green-500" />
                    ) : (
                      <div className="h-4 w-4 rounded-full border-2 border-muted" />
                    )}
                    <span className={item.done ? "text-muted-foreground line-through" : ""}>
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>
              {completion.tasks < 100 && (
                <Button variant="outline" size="sm" asChild className="w-full">
                  <Link href="/brand/new">
                    {t('dashboard.completion.createBrand')}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Link>
                </Button>
              )}
            </CardContent>
          </Card>
          )}
        </div>
        )}

        {/* Stats */}
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/20 dark:to-orange-950/20 border-amber-200 dark:border-amber-800">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">{t("cauris.title")}</p>
                  <p className="text-3xl font-bold text-amber-600">{cauris.toLocaleString()}</p>
                </div>
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/10">
                  <Coins className="h-6 w-6 text-amber-500" />
                </div>
              </div>
              <div className="mt-2">
                <Badge variant="secondary" className="text-xs">
                  <Zap className="h-3 w-3 mr-1" />
                  {t("cauris.unlimited")}
                </Badge>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">{t("dashboard.stats.total")}</p>
                  <p className="text-3xl font-bold">{stats.total}</p>
                </div>
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/10">
                  <FileText className="h-6 w-6 text-blue-500" />
                </div>
              </div>
              <div className="mt-2 flex gap-2">
                <Badge variant="secondary" className="text-xs">{t('dashboard.stats.draftsCount', {count: stats.draft})}</Badge>
                <Badge variant="secondary" className="text-xs">{t('dashboard.stats.publishedCount', {count: stats.published})}</Badge>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">{t('dashboard.brands.title')}</p>
                  <p className="text-3xl font-bold">{brands.length}</p>
                </div>
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-500/10">
                  <Sparkles className="h-6 w-6 text-purple-500" />
                </div>
              </div>
              <div className="mt-2">
                <Button variant="ghost" size="sm" asChild className="p-0 h-auto">
                  <Link href="/brand/new">
                    <Plus className="h-3 w-3 mr-1" />
                    {t('nav.newBrand')}
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Brands List */}
        {brands.length > 0 && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-base">{t('dashboard.brands.myBrands')}</CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/brand/new">
                  <Plus className="h-4 w-4 mr-1" />
                    {t('dashboard.brands.new')}
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {brands.map((brand) => (
                  <Link
                    key={brand.id}
                    href={`/brand/${brand.id}`}
                    className="group flex flex-col justify-between rounded-lg border p-4 transition-all hover:shadow-md hover:border-primary/50"
                  >
                    <div>
                      <h3 className="font-semibold group-hover:text-primary transition-colors">
                        {brand.name}
                      </h3>
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                        {brand.description || t('dashboard.brands.noDescription')}
                      </p>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1">
                      {(brand.niches as string[] | null)?.slice(0, 3).map((niche) => (
                        <Badge key={niche} variant="secondary" className="text-xs">
                          {niche}
                        </Badge>
                      ))}
                      {(brand.niches as string[] | null | undefined) && (brand.niches as string[]).length > 3 && (
                        <Badge variant="secondary" className="text-xs">
                          +{(brand.niches as string[]).length - 3}
                        </Badge>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Recent Posts */}
        {recentPosts && recentPosts.length > 0 && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-base">{t("dashboard.recentPosts.title")}</CardTitle>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/posts">{t("dashboard.recentPosts.viewAll")}</Link>
              </Button>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {recentPosts.map((post) => (
                  <Link key={post.id} href={`/post/${post.id}`}>
                    <div className="flex items-center justify-between rounded-lg border p-3 hover:bg-muted transition-colors">
                      <div className="flex items-center gap-3 min-w-0">
                        <Badge variant="secondary" className={statusColors[displayStatus(post.status)]}>
                          {displayStatus(post.status)}
                        </Badge>
                        <p className="line-clamp-1 text-sm">{post.content}</p>
                      </div>
                      <span className="text-xs text-muted-foreground whitespace-nowrap ml-4">
                        {post.brands?.name}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}
