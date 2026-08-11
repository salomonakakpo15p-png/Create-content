"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertCircle,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

import { createClient } from "@/utils/supabase/client";
import { normalizeText } from "@/lib/text-normalization";
import { DashboardLayout } from "@/components/dashboard-layout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/i18n/provider";

interface PlanningMetadata {
  theme?: string;
  postType?: string;
  angle?: string;
  objective?: string;
  approvalMode?: "per_post" | "weekly" | "monthly";
  approvalGroupKey?: string;
  generationMode?: "now" | "at_publish";
}

interface PostMetadata {
  planning?: PlanningMetadata;
  [key: string]: unknown;
}

interface ScheduledPost {
  id: string;
  brand_id: string;
  brand_name?: string;
  content: string;
  niche: string | null;
  tone: string | null;
  platform: string;
  scheduled_at: string;
  status: string;
  metadata: PostMetadata | null;
}

interface RawScheduledPost extends ScheduledPost {
  brands?: { name?: string | null } | null;
}

interface Brand {
  id: string;
  name: string;
  niches: string[] | null;
  platforms: string[] | null;
  tone: string | null;
}

type RefineMode = "idea" | "post" | "both";

const TONES = [
  { value: "professional", label: "Professional", emoji: "\uD83D\uDCBC" },
  { value: "friendly", label: "Friendly", emoji: "\uD83D\uDE0A" },
  { value: "casual", label: "Casual", emoji: "\uD83D\uDE0E" },
  { value: "humorous", label: "Humorous", emoji: "\uD83D\uDE02" },
  { value: "inspirational", label: "Inspirational", emoji: "\u2728" },
  { value: "educational", label: "Educational", emoji: "\uD83D\uDCDA" },
  { value: "technical", label: "Technical", emoji: "\uD83D\uDD27" },
  { value: "bold", label: "Bold", emoji: "\uD83D\uDD25" },
] as const;

const PLATFORM_FALLBACKS = ["linkedin", "telegram", "twitter", "instagram", "facebook", "tiktok"];

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-zinc-100 text-zinc-700",
  pending_approval: "bg-yellow-100 text-yellow-700",
  approved: "bg-green-100 text-green-700",
  scheduled: "bg-blue-100 text-blue-700",
  publishing: "bg-purple-100 text-purple-700",
  published: "bg-emerald-100 text-emerald-700",
  failed: "bg-red-100 text-red-700",
  cancelled: "bg-zinc-100 text-zinc-500",
};

const PRESET_TIMES = ["08:00", "09:00", "12:00", "15:00", "18:00", "20:00"];

function tomorrowDateString(): string {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function startOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfWeek(date: Date): Date {
  const start = startOfWeek(date);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  return end;
}

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1, 0, 0, 0, 0);
}

function endOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
}

function postInRange(post: ScheduledPost, from: Date, to: Date): boolean {
  const dt = new Date(post.scheduled_at);
  return dt >= from && dt <= to;
}

function planning(post: ScheduledPost): PlanningMetadata {
  return post.metadata?.planning || {};
}

export default function SchedulePage() {
  const router = useRouter();
  const supabase = createClient();
  const { t } = useI18n();

  const FREQUENCIES = [
    { value: "daily", label: t("schedule.frequencies.daily") },
    { value: "every_2_days", label: t("schedule.frequencies.every_2_days") },
    { value: "every_3_days", label: t("schedule.frequencies.every_3_days") },
    { value: "weekdays", label: t("schedule.frequencies.weekdays") },
    { value: "custom_weekdays", label: t("schedule.frequencies.custom_weekdays") },
  ] as const;

  const APPROVAL_MODES = [
    { value: "per_post", label: t("schedule.approvalModes.per_post") },
    { value: "weekly", label: t("schedule.approvalModes.weekly") },
    { value: "monthly", label: t("schedule.approvalModes.monthly") },
  ] as const;

  const GENERATION_MODES = [
    { value: "at_publish", label: t("schedule.generationModes.at_publish") },
    { value: "now", label: t("schedule.generationModes.now") },
  ] as const;

  const WEEKDAY_OPTIONS = [
    { value: 1, label: t("schedule.weekdays.mon") },
    { value: 2, label: t("schedule.weekdays.tue") },
    { value: 3, label: t("schedule.weekdays.wed") },
    { value: 4, label: t("schedule.weekdays.thu") },
    { value: 5, label: t("schedule.weekdays.fri") },
    { value: 6, label: t("schedule.weekdays.sat") },
    { value: 0, label: t("schedule.weekdays.sun") },
  ] as const;

  const [user, setUser] = useState<{ email?: string; full_name?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [posts, setPosts] = useState<ScheduledPost[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);

  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showGenerateDialog, setShowGenerateDialog] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [processingDue, setProcessingDue] = useState(false);
  const [editingPost, setEditingPost] = useState<ScheduledPost | null>(null);
  const [editTheme, setEditTheme] = useState("");
  const [editAngle, setEditAngle] = useState("");
  const [editObjective, setEditObjective] = useState("");
  const [editContent, setEditContent] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [promptEditPost, setPromptEditPost] = useState<ScheduledPost | null>(null);
  const [promptEditMode, setPromptEditMode] = useState<RefineMode>("both");
  const [promptEditInstruction, setPromptEditInstruction] = useState("");
  const [savingPromptEdit, setSavingPromptEdit] = useState(false);

  // Planning form state
  const [selectedBrand, setSelectedBrand] = useState("");
  const [selectedNiche, setSelectedNiche] = useState("General");
  const [selectedTone, setSelectedTone] = useState("professional");
  const [startDate, setStartDate] = useState(tomorrowDateString());
  const [periodDays, setPeriodDays] = useState("14");
  const [frequency, setFrequency] = useState("daily");
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [postsPerDay, setPostsPerDay] = useState("1");
  const [timeSlots, setTimeSlots] = useState<string[]>(["09:00"]);
  const [approvalMode, setApprovalMode] = useState("per_post");
  const [generationMode, setGenerationMode] = useState("at_publish");
  const [additionalInstructions, setAdditionalInstructions] = useState("");

  const selectedBrandData = useMemo(
    () => brands.find((brand) => brand.id === selectedBrand) || null,
    [brands, selectedBrand]
  );
  const selectedPlatforms = useMemo(() => {
    const raw =
      selectedBrandData?.platforms && selectedBrandData.platforms.length > 0
        ? selectedBrandData.platforms
        : PLATFORM_FALLBACKS;

    return [...new Set(raw.map((platform) => (platform === "twitter" ? "x" : platform)))];
  }, [selectedBrandData]);

  const loadData = useCallback(async () => {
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

    const [brandsRes, postsRes] = await Promise.all([
      supabase.from("brands").select("id, name, niches, platforms, tone").order("created_at", { ascending: false }),
      supabase
        .from("scheduled_posts")
        .select("*, brands(name)")
        .order("scheduled_at", { ascending: true }),
    ]);

    setBrands((brandsRes.data || []) as Brand[]);

    const mappedPosts = ((postsRes.data || []) as RawScheduledPost[]).map((post) => ({
      ...post,
      brand_name: post.brands?.name || undefined,
    }));

    setPosts(mappedPosts);
  }, [supabase, router]);

  useEffect(() => {
    const run = async () => {
      setLoading(true);
      await loadData();
      setLoading(false);
    };

    run();
  }, [loadData]);

  useEffect(() => {
    if (selectedBrand || brands.length === 0) return;
    const first = brands[0] as Brand;
    setSelectedBrand(first.id);
    setSelectedNiche(first.niches?.[0] || "General");
    setSelectedTone(first.tone || "professional");
  }, [brands, selectedBrand]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  const handleProcessDue = useCallback(
    async (silent = false) => {
      if (processingDue) return;
      setProcessingDue(true);
      try {
        const response = await fetch("/api/schedule/process-due", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Failed to process due posts");
        }

        if (!silent && data.processed > 0) {
          toast.success(`${data.published} ${t("schedule.published")}, ${data.failed} ${t("schedule.failed")}`);
        }

        if (data.processed > 0) {
          await loadData();
        }
      } catch (error) {
        if (!silent) {
          toast.error(error instanceof Error ? error.message : "Process failed");
        }
      } finally {
        setProcessingDue(false);
      }
    },
    [processingDue, loadData]
  );

  useEffect(() => {
    if (!user) return;

    const intervalId = setInterval(() => {
      handleProcessDue(true);
    }, 60_000);

    return () => clearInterval(intervalId);
  }, [user, handleProcessDue]);

  const handleBrandChange = (brandId: string) => {
    setSelectedBrand(brandId);
    const brand = brands.find((item) => item.id === brandId);
    if (!brand) return;

    setSelectedNiche(brand.niches?.[0] || "General");
    setSelectedTone(brand.tone || "professional");
  };

  const approvePosts = async (ids: string[], successMessage: string) => {
    if (ids.length === 0) {
      toast.info(t("schedule.noPendingPosts"));
      return;
    }

    const { error } = await supabase
      .from("scheduled_posts")
      .update({ status: "approved" })
      .in("id", ids);

    if (error) {
      toast.error(error.message);
      return;
    }

    setPosts((prev) =>
      prev.map((post) => (ids.includes(post.id) ? { ...post, status: "approved" } : post))
    );
    toast.success(successMessage);
  };

  const handleApproveAll = async () => {
    const ids = posts.filter((post) => post.status === "pending_approval").map((post) => post.id);
    await approvePosts(ids, t("schedule.approvedCount", { count: ids.length }));
  };

  const handleApproveWeek = async () => {
    const from = startOfWeek(selectedDate);
    const to = endOfWeek(selectedDate);

    const ids = posts
      .filter((post) => post.status === "pending_approval" && postInRange(post, from, to))
      .map((post) => post.id);

    await approvePosts(ids, t("schedule.approvedWeekCount", { count: ids.length }));
  };

  const handleApproveMonth = async () => {
    const from = startOfMonth(selectedDate);
    const to = endOfMonth(selectedDate);

    const ids = posts
      .filter((post) => post.status === "pending_approval" && postInRange(post, from, to))
      .map((post) => post.id);

    await approvePosts(ids, t("schedule.approvedMonthCount", { count: ids.length }));
  };

  const handleRejectPost = async (postId: string) => {
    const { error } = await supabase
      .from("scheduled_posts")
      .update({ status: "cancelled" })
      .eq("id", postId);

    if (error) {
      toast.error(error.message);
      return;
    }

    setPosts((prev) => prev.map((post) => (post.id === postId ? { ...post, status: "cancelled" } : post)));
    toast.success(t("schedule.cancelled"));
  };

  const handleDeletePost = async (postId: string) => {
    const { error } = await supabase.from("scheduled_posts").delete().eq("id", postId);

    if (error) {
      toast.error(error.message);
      return;
    }

    setPosts((prev) => prev.filter((post) => post.id !== postId));
    toast.success(t("schedule.deleted"));
  };

  const openEditDialog = (post: ScheduledPost) => {
    const p = planning(post);
    setEditingPost(post);
    setEditTheme(normalizeText(p.theme || ""));
    setEditAngle(normalizeText(p.angle || ""));
    setEditObjective(normalizeText(p.objective || ""));
    setEditContent(normalizeText(post.content || ""));
  };

  const closeEditDialog = (force = false) => {
    if (!force && savingEdit) return;
    setEditingPost(null);
    setEditTheme("");
    setEditAngle("");
    setEditObjective("");
    setEditContent("");
  };

  const handleSavePostEdit = async () => {
    if (!editingPost) return;

    const nextTheme = normalizeText(editTheme);
    const nextContent = normalizeText(editContent);
    if (!nextTheme) {
      toast.error(t("schedule.dialog.themeRequired"));
      return;
    }
    if (!nextContent) {
      toast.error(t("schedule.dialog.contentRequired"));
      return;
    }

    const currentMeta = (editingPost.metadata || {}) as Record<string, unknown>;
    const currentPlanning = (currentMeta.planning as Record<string, unknown> | undefined) || {};

    const nextMetadata: PostMetadata = {
      ...currentMeta,
      planning: {
        ...currentPlanning,
        theme: nextTheme,
        angle: normalizeText(editAngle),
        objective: normalizeText(editObjective),
      },
      edited_manually_at: new Date().toISOString(),
    };

    setSavingEdit(true);
    try {
      const { data, error } = await supabase
        .from("scheduled_posts")
        .update({
          content: nextContent,
          metadata: nextMetadata,
        })
        .eq("id", editingPost.id)
        .select("*, brands(name)")
        .single();

      if (error || !data) {
        throw new Error(error?.message || t("schedule.dialog.updateError"));
      }

      const typed = data as RawScheduledPost;
      const updated: ScheduledPost = {
        ...typed,
        brand_name: typed.brands?.name || undefined,
      };

      setPosts((prev) => prev.map((post) => (post.id === updated.id ? updated : post)));
      toast.success(t("schedule.dialog.updateSuccess"));
      closeEditDialog(true);
      void resendValidation(updated);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("schedule.dialog.updateError"));
    } finally {
      setSavingEdit(false);
    }
  };

  // Après modification d'un post en attente de validation, renvoie la
  // nouvelle version sur les canaux de validation (Telegram/email).
  const resendValidation = async (post: { id: string; status: string }) => {
    if (post.status !== "pending_approval") return;
    try {
      const response = await fetch("/api/schedule/notify-validation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scheduledPostId: post.id }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.sent) {
        toast.info(t("schedule.dialog.revalidationSent"));
      }
    } catch {
      // best effort : la validation reste possible dans l'app
    }
  };

  const openPromptEditDialog = (post: ScheduledPost) => {
    setPromptEditPost(post);
    setPromptEditMode("both");
    setPromptEditInstruction("");
  };

  const closePromptEditDialog = (force = false) => {
    if (!force && savingPromptEdit) return;
    setPromptEditPost(null);
    setPromptEditMode("both");
    setPromptEditInstruction("");
  };

  const handleSavePromptEdit = async () => {
    if (!promptEditPost) return;
    const instruction = promptEditInstruction.trim();
    if (!instruction) {
      toast.error(t("schedule.dialog.instructionRequired"));
      return;
    }

    setSavingPromptEdit(true);
    try {
      const response = await fetch("/api/schedule/refine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scheduledPostId: promptEditPost.id,
          mode: promptEditMode,
          instruction,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || t("schedule.dialog.aiEditError"));
      }

      const updated = data.post as ScheduledPost;
      setPosts((prev) =>
        prev.map((post) => (post.id === updated.id ? { ...post, ...updated } : post))
      );
      toast.success(t("schedule.dialog.aiEditSuccess"));
      closePromptEditDialog(true);
      void resendValidation(updated);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("schedule.dialog.aiEditError"));
    } finally {
      setSavingPromptEdit(false);
    }
  };

  const toggleWeekday = (day: number) => {
    setWeekdays((prev) => {
      if (prev.includes(day)) return prev.filter((d) => d !== day);
      return [...prev, day].sort();
    });
  };

  const toggleTimeSlot = (slot: string) => {
    setTimeSlots((prev) => {
      if (prev.includes(slot)) {
        if (prev.length === 1) return prev;
        return prev.filter((s) => s !== slot);
      }
      return [...prev, slot].sort();
    });
  };

  const handleGenerateBatch = async () => {
    if (!selectedBrand) {
      toast.error(t("schedule.generate.selectBrand"));
      return;
    }

    if (frequency === "custom_weekdays" && weekdays.length === 0) {
      toast.error(t("schedule.generate.selectDayError"));
      return;
    }

    if (timeSlots.length === 0) {
      toast.error(t("schedule.generate.selectTimeError"));
      return;
    }

    setGenerating(true);
    try {
      const response = await fetch("/api/schedule/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: selectedBrand,
          niche: selectedNiche,
          tone: selectedTone,
          platforms: selectedPlatforms,
          startDate,
          periodDays: parseInt(periodDays, 10),
          frequency,
          weekdays,
          postsPerDay: parseInt(postsPerDay, 10),
          timeSlots,
          approvalMode,
          generationMode,
          additionalInstructions: additionalInstructions.trim() || undefined,
          language: "fr",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || t("schedule.generate.planningFailed"));
      }

      const created = (data.posts || []) as ScheduledPost[];
      setPosts((prev) =>
        [...prev, ...created].sort(
          (a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime()
        )
      );
      setShowGenerateDialog(false);
      toast.success(t("schedule.generate.plannedCount", { count: created.length }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("schedule.generate.generationError"));
    } finally {
      setGenerating(false);
    }
  };

  const pendingCount = posts.filter((post) => post.status === "pending_approval").length;
  const approvedCount = posts.filter((post) => post.status === "approved").length;
  const publishedCount = posts.filter((post) => post.status === "published").length;

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    return {
      daysInMonth: lastDay.getDate(),
      startingDay: firstDay.getDay(),
    };
  };

  const getPostsForDate = (date: Date) => {
    return posts.filter((post) => {
      const d = new Date(post.scheduled_at);
      return (
        d.getFullYear() === date.getFullYear() &&
        d.getMonth() === date.getMonth() &&
        d.getDate() === date.getDate()
      );
    });
  };

  const { daysInMonth, startingDay } = getDaysInMonth(selectedDate);
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  const prevMonth = () => {
    setSelectedDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth() - 1, 1));
  };

  const nextMonth = () => {
    setSelectedDate(new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 1));
  };

  if (loading) {
    return (
      <DashboardLayout user={user || { email: "" }} onSignOut={handleSignOut}>
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout user={user || { email: "" }} onSignOut={handleSignOut}>
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold">{t("schedule.title")}</h1>
            <p className="text-muted-foreground">
              {t("schedule.subtitle")}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => handleProcessDue()} disabled={processingDue}>
              <Loader2 className={"mr-2 h-4 w-4 animate-spin" + (processingDue ? "" : " hidden")} />
              <RefreshCw className={"mr-2 h-4 w-4" + (processingDue ? " hidden" : "")} />
              {t("schedule.processDue")}
            </Button>
            <Button onClick={() => setShowGenerateDialog(true)}>
              <Sparkles className="mr-2 h-4 w-4" />
              {t("schedule.generatePlanning")}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <Card>
            <CardContent className="pt-6">
              <p className="text-sm text-muted-foreground">{t("schedule.stats.pending")}</p>
              <p className="text-2xl font-bold text-yellow-600">{pendingCount}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <p className="text-sm text-muted-foreground">{t("schedule.stats.approved")}</p>
              <p className="text-2xl font-bold text-blue-600">{approvedCount}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <p className="text-sm text-muted-foreground">{t("schedule.stats.published")}</p>
              <p className="text-2xl font-bold text-green-600">{publishedCount}</p>
            </CardContent>
          </Card>
        </div>

        {pendingCount > 0 && (
          <Card className="border-yellow-200 bg-yellow-50/60">
            <CardContent className="space-y-3 py-4">
              <div className="flex items-center gap-3">
                <AlertCircle className="h-5 w-5 text-yellow-700" />
                <div>
                  <p className="font-medium">{t("schedule.pendingApproval", { count: pendingCount })}</p>
                  <p className="text-sm text-muted-foreground">{t("schedule.pendingValidationHint")}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={handleApproveAll}>{t("schedule.approveAll")}</Button>
                <Button size="sm" variant="outline" onClick={handleApproveWeek}>{t("schedule.approveWeek")}</Button>
                <Button size="sm" variant="outline" onClick={handleApproveMonth}>{t("schedule.approveMonth")}</Button>
              </div>
            </CardContent>
          </Card>
        )}

        <Tabs defaultValue="calendar" className="space-y-4">
          <TabsList>
            <TabsTrigger value="calendar">
              <Calendar className="mr-2 h-4 w-4" /> {t("schedule.calendar")}
            </TabsTrigger>
            <TabsTrigger value="list">
              <FileText className="mr-2 h-4 w-4" /> {t("schedule.list")}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="calendar">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>
                  {selectedDate.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
                </CardTitle>
                <div className="flex gap-2">
                  <Button variant="outline" size="icon" onClick={prevMonth}>
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button variant="outline" size="icon" onClick={nextMonth}>
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-7 gap-1">
                  {[t("schedule.calendarDays.sun"), t("schedule.calendarDays.mon"), t("schedule.calendarDays.tue"), t("schedule.calendarDays.wed"), t("schedule.calendarDays.thu"), t("schedule.calendarDays.fri"), t("schedule.calendarDays.sat")].map((day, idx) => (
                    <div key={idx} className="p-2 text-center text-xs font-medium text-muted-foreground">
                      {day}
                    </div>
                  ))}

                  {Array.from({ length: startingDay }).map((_, i) => (
                    <div key={`empty-${i}`} className="p-2" />
                  ))}

                  {days.map((day) => {
                    const date = new Date(selectedDate.getFullYear(), selectedDate.getMonth(), day);
                    const dayPosts = getPostsForDate(date);
                    const isToday = date.toDateString() === new Date().toDateString();

                    return (
                      <div
                        key={day}
                        className={`min-h-[100px] rounded-lg border p-1 ${isToday ? "border-primary bg-primary/5" : "hover:bg-muted/50"}`}
                      >
                        <div className={`px-1 text-xs font-medium ${isToday ? "text-primary" : ""}`}>{day}</div>
                        <div className="space-y-1">
                          {dayPosts.slice(0, 2).map((post) => (
                            <div
                              key={post.id}
                              className={`rounded px-1 py-0.5 text-[10px] leading-tight ${STATUS_COLORS[post.status]}`}
                              title={planning(post).theme || post.content}
                            >
                              {(planning(post).theme || post.content).slice(0, 40)}
                            </div>
                          ))}
                          {dayPosts.length > 2 && (
                            <div className="text-center text-[10px] text-muted-foreground">
                              +{dayPosts.length - 2}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="list">
            <div className="space-y-3">
              {posts.length === 0 ? (
                <Card className="border-dashed">
                  <CardContent className="py-10 text-center text-sm text-muted-foreground">
                    {t("schedule.empty")}
                  </CardContent>
                </Card>
              ) : (
                posts.map((post) => {
                  const p = planning(post);
                  const displayTheme = normalizeText(p.theme || t("schedule.themeUndefined"));
                  const displayExcerpt = normalizeText(p.angle || post.content);
                  return (
                    <Card key={post.id}>
                      <CardContent className="py-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge className={STATUS_COLORS[post.status]}>{post.status.replaceAll("_", " ")}</Badge>
                              <Badge variant="outline">{post.platform}</Badge>
                              {post.tone && <Badge variant="secondary">{post.tone}</Badge>}
                              {p.postType && <Badge variant="secondary">{p.postType}</Badge>}
                            </div>

                            <p className="text-sm font-medium">{displayTheme}</p>
                            <p className="text-sm text-muted-foreground line-clamp-2">
                              {displayExcerpt}
                            </p>

                            <div className="text-xs text-muted-foreground">
                              {post.brand_name || post.brand_id} • {new Date(post.scheduled_at).toLocaleString("fr-FR")}
                            </div>
                          </div>

                          <div className="flex items-center gap-1">
                            <Button size="sm" variant="outline" onClick={() => openEditDialog(post)}>
                              {t("schedule.edit")}
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => openPromptEditDialog(post)}>
                              {t("schedule.promptAI")}
                            </Button>
                            {post.status === "pending_approval" && (
                              <>
                                <Button size="icon" variant="ghost" onClick={() => approvePosts([post.id], t("schedule.postApproved"))}>
                                  <Check className="h-4 w-4 text-green-600" />
                                </Button>
                                <Button size="icon" variant="ghost" onClick={() => handleRejectPost(post.id)}>
                                  <X className="h-4 w-4 text-red-600" />
                                </Button>
                              </>
                            )}
                            <Button size="icon" variant="ghost" onClick={() => handleDeletePost(post.id)}>
                              <Trash2 className="h-4 w-4 text-muted-foreground" />
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>

      <Dialog
        open={Boolean(promptEditPost)}
        onOpenChange={(open) => {
          if (!open) closePromptEditDialog();
        }}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("schedule.dialog.promptEditTitle")}</DialogTitle>
            <DialogDescription>
              {t("schedule.dialog.promptEditDescription")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t("schedule.dialog.modificationType")}</Label>
              <Select
                value={promptEditMode}
                onValueChange={(value) => setPromptEditMode(value as RefineMode)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="idea">{t("schedule.dialog.ideaOnly")}</SelectItem>
                  <SelectItem value="post">{t("schedule.dialog.postOnly")}</SelectItem>
                  <SelectItem value="both">{t("schedule.dialog.ideaAndPost")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{t("schedule.dialog.instruction")}</Label>
              <Textarea
                value={promptEditInstruction}
                onChange={(e) => setPromptEditInstruction(e.target.value)}
                rows={5}
                placeholder={t("schedule.dialog.instructionPlaceholder")}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => closePromptEditDialog()} disabled={savingPromptEdit}>
              {t("common.cancel")}
            </Button>
            <Button onClick={handleSavePromptEdit} disabled={savingPromptEdit}>
              <Loader2 className={"mr-2 h-4 w-4 animate-spin" + (savingPromptEdit ? "" : " hidden")} />
              {t("common.apply")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(editingPost)}
        onOpenChange={(open) => {
          if (!open) closeEditDialog();
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("schedule.dialog.editTitle")}</DialogTitle>
            <DialogDescription>
              {t("schedule.dialog.editDescription")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t("schedule.dialog.theme")}</Label>
              <Textarea value={editTheme} onChange={(e) => setEditTheme(e.target.value)} rows={2} />
            </div>
            <div className="space-y-1.5">
              <Label>{t("schedule.dialog.angle")}</Label>
              <Textarea value={editAngle} onChange={(e) => setEditAngle(e.target.value)} rows={2} />
            </div>
            <div className="space-y-1.5">
              <Label>{t("schedule.dialog.objective")}</Label>
              <Textarea value={editObjective} onChange={(e) => setEditObjective(e.target.value)} rows={2} />
            </div>
            <div className="space-y-1.5">
              <Label>{t("schedule.dialog.content")}</Label>
              <Textarea value={editContent} onChange={(e) => setEditContent(e.target.value)} rows={7} />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => closeEditDialog()} disabled={savingEdit}>
              {t("common.cancel")}
            </Button>
            <Button onClick={handleSavePostEdit} disabled={savingEdit}>
              <Loader2 className={"mr-2 h-4 w-4 animate-spin" + (savingEdit ? "" : " hidden")} />
              {t("schedule.dialog.saved")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showGenerateDialog} onOpenChange={setShowGenerateDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("schedule.generate.title")}</DialogTitle>
            <DialogDescription>
              {t("schedule.generate.description")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("schedule.generate.brand")}</Label>
                <Select value={selectedBrand} onValueChange={handleBrandChange}>
                  <SelectTrigger>
                    <SelectValue placeholder={t("schedule.generate.brandPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {brands.map((brand) => (
                      <SelectItem key={brand.id} value={brand.id}>
                        {brand.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("schedule.generate.niche")}</Label>
                <Select value={selectedNiche} onValueChange={setSelectedNiche}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(selectedBrandData?.niches && selectedBrandData.niches.length > 0
                      ? selectedBrandData.niches
                      : ["General"]
                    ).map((niche) => (
                      <SelectItem key={niche} value={niche}>
                        {niche}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>{t("schedule.generate.startDate")}</Label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-2">
                <Label>{t("schedule.generate.period")}</Label>
                <Select value={periodDays} onValueChange={setPeriodDays}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="7">{t("schedule.generate.period7")}</SelectItem>
                    <SelectItem value="14">{t("schedule.generate.period14")}</SelectItem>
                    <SelectItem value="30">{t("schedule.generate.period30")}</SelectItem>
                    <SelectItem value="60">{t("schedule.generate.period60")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("common.postsPerDay")}</Label>
                <Select value={postsPerDay} onValueChange={setPostsPerDay}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1</SelectItem>
                    <SelectItem value="2">2</SelectItem>
                    <SelectItem value="3">3</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("schedule.generate.frequency")}</Label>
                <Select value={frequency} onValueChange={setFrequency}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {FREQUENCIES.map((f) => (
                      <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("schedule.generate.tone")}</Label>
                <Select value={selectedTone} onValueChange={setSelectedTone}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TONES.map((tone) => (
                      <SelectItem key={tone.value} value={tone.value}>{tone.emoji} {tone.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t("schedule.generate.platformDistribution")}</Label>
              <div className="rounded-md border bg-muted/20 px-3 py-2">
                <div className="flex flex-wrap gap-1.5">
                  {selectedPlatforms.map((platform) => (
                    <Badge key={platform} variant="secondary" className="text-[11px]">
                      {platform}
                    </Badge>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {t("schedule.generate.platformHint")}
                </p>
              </div>
            </div>

            {frequency === "custom_weekdays" && (
              <div className="space-y-2">
                <Label>{t("schedule.generate.customDays")}</Label>
                <div className="flex flex-wrap gap-2">
                  {WEEKDAY_OPTIONS.map((day) => (
                    <Button
                      key={day.value}
                      type="button"
                      size="sm"
                      variant={weekdays.includes(day.value) ? "default" : "outline"}
                      onClick={() => toggleWeekday(day.value)}
                    >
                      {day.label}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label>{t("schedule.generate.timeSlots")}</Label>
              <div className="flex flex-wrap gap-2">
                {PRESET_TIMES.map((slot) => (
                  <Button
                    key={slot}
                    type="button"
                    size="sm"
                    variant={timeSlots.includes(slot) ? "default" : "outline"}
                    onClick={() => toggleTimeSlot(slot)}
                  >
                    {slot}
                  </Button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>{t("schedule.generate.approval")}</Label>
                <Select value={approvalMode} onValueChange={setApprovalMode}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {APPROVAL_MODES.map((mode) => (
                      <SelectItem key={mode.value} value={mode.value}>{mode.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("schedule.generate.generation")}</Label>
                <Select value={generationMode} onValueChange={setGenerationMode}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {GENERATION_MODES.map((mode) => (
                      <SelectItem key={mode.value} value={mode.value}>{mode.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t("schedule.generate.additionalInstructions")}</Label>
              <Textarea
                value={additionalInstructions}
                onChange={(e) => setAdditionalInstructions(e.target.value)}
                rows={3}
                placeholder={t("schedule.generate.instructionsPlaceholder")}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowGenerateDialog(false)}>{t("common.cancel")}</Button>
            <Button onClick={handleGenerateBatch} disabled={generating}>
              <Loader2 className={"mr-2 h-4 w-4 animate-spin" + (generating ? "" : " hidden")} />
              <Sparkles className={"mr-2 h-4 w-4" + (generating ? " hidden" : "")} />
              {t("schedule.generate.generate")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
