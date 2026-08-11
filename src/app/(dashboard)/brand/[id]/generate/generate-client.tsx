"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Calendar, ChevronDown, ChevronUp, Sparkles, Loader2, PencilLine, Wand2, Plus, X, Link2, FileText, Video } from "lucide-react";

import { createClient } from "@/utils/supabase/client";
import type { Brand } from "@/lib/types";
import { normalizeText } from "@/lib/text-normalization";
import { DashboardLayout } from "@/components/dashboard-layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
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

const PRESET_TIMES = ["08:00", "09:00", "12:00", "15:00", "18:00", "20:00"];

type Frequency = "daily" | "every_2_days" | "every_3_days" | "weekdays" | "custom_weekdays";
type ApprovalMode = "per_post" | "weekly" | "monthly";
type GenerationMode = "at_publish" | "now";
type PlannerMode = "simple" | "advanced";

interface PlannedPost {
  id: string;
  scheduled_at: string;
  status: string;
  tone: string | null;
  content: string;
  platform: string;
  metadata: {
    planning?: {
      theme?: string;
      postType?: string;
      angle?: string;
      objective?: string;
      language?: string;
      crossPostGroupId?: string;
    };
  } | null;
}

type RefineMode = "idea" | "post" | "both";
type PostLength = "short" | "medium" | "long";

function tomorrowDateString(): string {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseTimeToMinutes(value: string): number | null {
  const match = value.match(/^([01]\d|2[0-3]):([0-5]\d)$/);
  if (!match) return null;
  const hour = parseInt(match[1], 10);
  const minute = parseInt(match[2], 10);
  return hour * 60 + minute;
}

function formatMinutesToTime(value: number): string {
  const hour = Math.floor(value / 60);
  const minute = value % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function buildIntervalTimeSlots(
  firstTime: string,
  intervalMinutes: number,
  postsPerDay: number
): string[] | null {
  const startMinutes = parseTimeToMinutes(firstTime);
  if (startMinutes === null) return null;
  if (!Number.isFinite(intervalMinutes) || intervalMinutes < 15) return null;

  const safePostsPerDay = Math.max(1, postsPerDay);
  const slots: string[] = [];

  for (let index = 0; index < safePostsPerDay; index += 1) {
    const totalMinutes = startMinutes + index * intervalMinutes;
    if (totalMinutes > 23 * 60 + 59) {
      return null;
    }
    slots.push(formatMinutesToTime(totalMinutes));
  }

  return slots;
}

export default function GenerateClientPage({ brand }: { brand: Brand }) {
  const { t } = useI18n();
  const router = useRouter();
  const supabase = createClient();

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
  const [loading, setLoading] = useState(false);

  const niches = (brand.niches as string[]) || [];
  const platforms = ((brand.platforms as string[]) || []).map((platform) =>
    platform.trim().toLowerCase() === "twitter" ? "x" : platform
  );
  const targetPlatforms = platforms.length > 0 ? [...new Set(platforms)] : ["linkedin"];

  const [selectedNiche, setSelectedNiche] = useState(niches[0] || "General");
  const [selectedTone, setSelectedTone] = useState(brand.tone || "professional");
  const [language, setLanguage] = useState("fr");
  const [plannerMode, setPlannerMode] = useState<PlannerMode>("simple");

  const [startDate, setStartDate] = useState(tomorrowDateString());
  const [periodDays, setPeriodDays] = useState("3");
  const [frequency, setFrequency] = useState<Frequency>("daily");
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [postsPerDay, setPostsPerDay] = useState("1");
  const [firstPostTime, setFirstPostTime] = useState("09:00");
  const [intervalMinutes, setIntervalMinutes] = useState("120");
  const [timeSlots, setTimeSlots] = useState<string[]>(["09:00"]);
  const [approvalMode, setApprovalMode] = useState<ApprovalMode>("per_post");
  const [generationMode, setGenerationMode] = useState<GenerationMode>("at_publish");
  const [postLength, setPostLength] = useState<PostLength>("medium");
  const [additionalInstructions, setAdditionalInstructions] = useState("");
  const [examples, setExamples] = useState<Array<{ type: "text" | "url" | "video"; content: string }>>([]);
  const [newExampleType, setNewExampleType] = useState<"text" | "url" | "video">("text");
  const [newExampleContent, setNewExampleContent] = useState("");

  const [plannedPosts, setPlannedPosts] = useState<PlannedPost[]>([]);
  const [expandedPosts, setExpandedPosts] = useState<Set<string>>(new Set());
  const [manualEditPostId, setManualEditPostId] = useState<string | null>(null);
  const [manualTheme, setManualTheme] = useState("");
  const [manualAngle, setManualAngle] = useState("");
  const [manualObjective, setManualObjective] = useState("");
  const [manualContent, setManualContent] = useState("");
  const [savingManualEdit, setSavingManualEdit] = useState(false);

  const [refinePostId, setRefinePostId] = useState<string | null>(null);
  const [refineMode, setRefineMode] = useState<RefineMode>("both");
  const [refinePrompt, setRefinePrompt] = useState("");
  const [refining, setRefining] = useState(false);

  useEffect(() => {
    const loadUser = async () => {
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

    loadUser();
  }, [router, supabase]);

  const handlePlannerModeChange = (mode: PlannerMode) => {
    setPlannerMode(mode);
    if (mode === "simple" && !["2", "3", "7", "14"].includes(periodDays)) {
      setPeriodDays("3");
    }
  };

  const estimatedSlots = useMemo(() => {
    const days = Math.max(1, parseInt(periodDays, 10) || 1);
    const ppd = Math.max(1, parseInt(postsPerDay, 10) || 1);

    if (frequency === "daily") return days * ppd;
    if (frequency === "every_2_days") return Math.ceil(days / 2) * ppd;
    if (frequency === "every_3_days") return Math.ceil(days / 3) * ppd;
    if (frequency === "weekdays") return Math.ceil((days * 5) / 7) * ppd;

    const selected = weekdays.length || 1;
    return Math.ceil((days * selected) / 7) * ppd;
  }, [periodDays, postsPerDay, frequency, weekdays]);

  const simpleTimeSlotsPreview = useMemo(() => {
    const postsPerDayNumber = Math.max(1, parseInt(postsPerDay, 10) || 1);
    const intervalNumber = Math.trunc(parseInt(intervalMinutes, 10) || 0);
    return buildIntervalTimeSlots(firstPostTime, intervalNumber, postsPerDayNumber);
  }, [firstPostTime, intervalMinutes, postsPerDay]);

  const repeatedThemeKeys = useMemo(() => {
    const counts = new Map<string, number>();
    const countedByGroup = new Set<string>();

    for (const post of plannedPosts) {
      const planning = post.metadata?.planning;
      const theme = normalizeText(planning?.theme || "").toLowerCase();
      if (!theme) continue;

      const groupKey = planning?.crossPostGroupId || post.id;
      const uniqueKey = `${theme}::${groupKey}`;
      if (countedByGroup.has(uniqueKey)) continue;
      countedByGroup.add(uniqueKey);

      counts.set(theme, (counts.get(theme) || 0) + 1);
    }

    return new Set(
      Array.from(counts.entries())
        .filter(([, count]) => count > 1)
        .map(([theme]) => theme)
    );
  }, [plannedPosts]);

  const addExample = () => {
    if (!newExampleContent.trim()) return;
    setExamples((prev) => [...prev, { type: newExampleType, content: newExampleContent.trim() }]);
    setNewExampleContent("");
  };

  const removeExample = (index: number) => {
    setExamples((prev) => prev.filter((_, i) => i !== index));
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

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  const handleGenerate = async () => {
    if (frequency === "custom_weekdays" && weekdays.length === 0) {
      toast.error(t("planner.selectDayError"));
      return;
    }

    const postsPerDayNumber = Math.max(1, parseInt(postsPerDay, 10) || 1);
    const periodDaysNumber = Math.max(1, parseInt(periodDays, 10) || 1);
    const intervalNumber = Math.trunc(parseInt(intervalMinutes, 10) || 0);

    let effectiveTimeSlots = timeSlots;

    if (plannerMode === "simple") {
      if (!Number.isFinite(intervalNumber) || intervalNumber < 15 || intervalNumber > 720) {
        toast.error(t("planner.intervalError"));
        return;
      }

      const generatedSlots = buildIntervalTimeSlots(firstPostTime, intervalNumber, postsPerDayNumber);
      if (!generatedSlots) {
        toast.error(t("planner.intervalOverflow"));
        return;
      }
      effectiveTimeSlots = generatedSlots;
    }

    if (plannerMode === "advanced" && timeSlots.length === 0) {
      toast.error(t("planner.selectTimeError"));
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/schedule/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandId: brand.id,
          niche: selectedNiche,
          platforms: targetPlatforms,
          tone: selectedTone,
          language,
          startDate,
          periodDays: periodDaysNumber,
          frequency,
          weekdays,
          postsPerDay: postsPerDayNumber,
          timeSlots: effectiveTimeSlots,
          firstPostTime: plannerMode === "simple" ? firstPostTime : undefined,
          intervalMinutes: plannerMode === "simple" ? intervalNumber : undefined,
          plannerMode,
          approvalMode,
          generationMode,
          postLength,
          additionalInstructions: additionalInstructions.trim() || undefined,
          examples: examples.length > 0 ? examples : undefined,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || t("planner.planningFailed"));
      }

      const posts = (data.posts || []) as PlannedPost[];
      setPlannedPosts(posts);
      toast.success(t("planner.plannedCount", { count: posts.length }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("planner.planningFailed"));
    } finally {
      setLoading(false);
    }
  };

  const openManualEditDialog = (post: PlannedPost) => {
    const planning = post.metadata?.planning;
    setManualEditPostId(post.id);
    setManualTheme(normalizeText(planning?.theme || ""));
    setManualAngle(normalizeText(planning?.angle || ""));
    setManualObjective(normalizeText(planning?.objective || ""));
    setManualContent(normalizeText(post.content || ""));
  };

  const closeManualEditDialog = (force = false) => {
    if (!force && savingManualEdit) return;
    setManualEditPostId(null);
    setManualTheme("");
    setManualAngle("");
    setManualObjective("");
    setManualContent("");
  };

  const handleSaveManualEdit = async () => {
    if (!manualEditPostId) return;
    const target = plannedPosts.find((item) => item.id === manualEditPostId);
    if (!target) return;

    const nextTheme = normalizeText(manualTheme);
    const nextAngle = normalizeText(manualAngle);
    const nextObjective = normalizeText(manualObjective);
    const nextContent = normalizeText(manualContent);

    if (!nextTheme) {
      toast.error(t("planner.dialog.themeRequired"));
      return;
    }

    if (!nextContent) {
      toast.error(t("planner.dialog.contentRequired"));
      return;
    }

    const metadata = (target.metadata || {}) as Record<string, unknown>;
    const planning = (metadata.planning as Record<string, unknown> | undefined) || {};

    const nextMetadata: Record<string, unknown> = {
      ...metadata,
      planning: {
        ...planning,
        theme: nextTheme,
        angle: nextAngle,
        objective: nextObjective,
      },
      edited_manually_at: new Date().toISOString(),
    };

    setSavingManualEdit(true);
    try {
      const { data, error } = await supabase
        .from("scheduled_posts")
        .update({
          content: nextContent,
          metadata: nextMetadata,
        })
        .eq("id", manualEditPostId)
        .select("id, scheduled_at, status, tone, content, platform, metadata")
        .single();

      if (error || !data) {
        throw new Error(error?.message || "Failed to save changes");
      }

      const updatedPost = data as PlannedPost;
      setPlannedPosts((prev) =>
        prev.map((item) => (item.id === updatedPost.id ? updatedPost : item))
      );
      toast.success(t("planner.dialog.savedSuccess"));
      closeManualEditDialog(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("planner.dialog.saveError"));
    } finally {
      setSavingManualEdit(false);
    }
  };

  const togglePostExpanded = (postId: string) => {
    setExpandedPosts((prev) => {
      const next = new Set(prev);
      if (next.has(postId)) {
        next.delete(postId);
      } else {
        next.add(postId);
      }
      return next;
    });
  };

  const openRefineDialog = (post: PlannedPost) => {
    setRefinePostId(post.id);
    setRefineMode("both");
    setRefinePrompt("");
  };

  const closeRefineDialog = (force = false) => {
    if (!force && refining) return;
    setRefinePostId(null);
    setRefinePrompt("");
    setRefineMode("both");
  };

  const handleRefineWithPrompt = async () => {
    if (!refinePostId) return;
    const prompt = refinePrompt.trim();
    if (!prompt) {
      toast.error(t("planner.dialog.instructionRequired"));
      return;
    }

    setRefining(true);
    try {
      const response = await fetch("/api/schedule/refine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scheduledPostId: refinePostId,
          mode: refineMode,
          instruction: prompt,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || t("planner.dialog.refineError"));
      }

      const updated = data.post as PlannedPost;
      setPlannedPosts((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );

      toast.success(t("planner.dialog.refineSuccess"));
      closeRefineDialog(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("planner.dialog.refineError"));
    } finally {
      setRefining(false);
    }
  };

  if (!user) {
    return (
      <DashboardLayout user={{ email: "" }} onSignOut={() => {}}>
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout user={user} onSignOut={handleSignOut}>
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href={`/brand/${brand.id}`} aria-label={t("common.back")}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold">{t("planner.title")}</h1>
            <p className="truncate text-muted-foreground">{brand.name}</p>
          </div>
        </div>

        <div className="space-y-6">
          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>{t("planner.settingsTitle")}</CardTitle>
              <CardDescription>
                {t("planner.settingsDescription")}
              </CardDescription>
            </CardHeader>
            <CardContent className="min-w-0 space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>{t("planner.interface")}</Label>
                  <Select value={plannerMode} onValueChange={(value) => handlePlannerModeChange(value as PlannerMode)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="simple">{t("planner.simpleMode")}</SelectItem>
                      <SelectItem value="advanced">{t("planner.advancedMode")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="rounded-md border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                  {plannerMode === "simple"
                    ? t("planner.simpleHint")
                    : t("planner.advancedHint")}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>{t("planner.niche")}</Label>
                  <Select value={selectedNiche} onValueChange={setSelectedNiche}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {niches.length > 0 ? (
                        niches.map((niche) => (
                          <SelectItem key={niche} value={niche}>
                            {niche}
                          </SelectItem>
                        ))
                      ) : (
                        <SelectItem value="General">General</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>{t("planner.platformDistribution")}</Label>
                  <div className="rounded-md border bg-muted/20 px-3 py-2">
                    <div className="flex flex-wrap gap-1.5">
                      {targetPlatforms.map((platform) => (
                        <Badge key={platform} variant="secondary" className="text-[11px]">
                          {platform}
                        </Badge>
                      ))}
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {t("planner.platformHint")}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="planner-start-date">{t("planner.startDate")}</Label>
                  <Input
                    id="planner-start-date"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("planner.period")}</Label>
                  <Select value={periodDays} onValueChange={setPeriodDays}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {plannerMode === "simple" ? (
                        <>
                          <SelectItem value="2">{t("planner.periodTest2")}</SelectItem>
                          <SelectItem value="3">{t("planner.periodTest3")}</SelectItem>
                          <SelectItem value="7">{t("planner.period7")}</SelectItem>
                          <SelectItem value="14">{t("planner.period14")}</SelectItem>
                        </>
                      ) : (
                        <>
                          <SelectItem value="7">{t("planner.period7")}</SelectItem>
                          <SelectItem value="14">{t("planner.period14")}</SelectItem>
                          <SelectItem value="30">{t("planner.period30")}</SelectItem>
                          <SelectItem value="60">{t("planner.period60")}</SelectItem>
                        </>
                      )}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>{t("planner.postsPerDay")}</Label>
                  <Select value={postsPerDay} onValueChange={setPostsPerDay}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1</SelectItem>
                      <SelectItem value="2">2</SelectItem>
                      <SelectItem value="3">3</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label>{t("planner.frequency")}</Label>
                <Select value={frequency} onValueChange={(value) => setFrequency(value as Frequency)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FREQUENCIES.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {frequency === "custom_weekdays" && (
                <div className="space-y-2">
                  <Label>{t("planner.customDays")}</Label>
                  <div className="flex flex-wrap gap-2">
                    {WEEKDAY_OPTIONS.map((day) => (
                      <Button
                        key={day.value}
                        type="button"
                        variant={weekdays.includes(day.value) ? "default" : "outline"}
                        size="sm"
                        onClick={() => toggleWeekday(day.value)}
                      >
                        {day.label}
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              {plannerMode === "simple" ? (
                <div className="grid grid-cols-1 gap-4 rounded-lg border bg-muted/20 p-4 sm:grid-cols-3">
                  <div className="space-y-2">
                    <Label htmlFor="planner-first-post">{t("planner.firstPost")}</Label>
                    <Input
                      id="planner-first-post"
                      type="time"
                      value={firstPostTime}
                      onChange={(e) => setFirstPostTime(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="planner-interval">{t("planner.interval")}</Label>
                    <Input
                      id="planner-interval"
                      type="number"
                      min={15}
                      max={720}
                      step={15}
                      inputMode="numeric"
                      value={intervalMinutes}
                      onChange={(e) => setIntervalMinutes(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{t("planner.generatedSlots")}</Label>
                    <div className="rounded-md border bg-background px-3 py-2">
                      {simpleTimeSlotsPreview ? (
                        <div className="flex min-h-6 flex-wrap gap-1">
                          {simpleTimeSlotsPreview.map((slot) => (
                            <Badge key={slot} variant="secondary" className="font-mono text-[11px]">
                              {slot}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-destructive">{t("common.invalidConfig")}</p>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <Label>{t("planner.publishTimeSlots")}</Label>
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
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>{t("planner.validationMode")}</Label>
                  <Select value={approvalMode} onValueChange={(value) => setApprovalMode(value as ApprovalMode)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {APPROVAL_MODES.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>{t("planner.generationMode")}</Label>
                  <Select value={generationMode} onValueChange={(value) => setGenerationMode(value as GenerationMode)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {GENERATION_MODES.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>{t("planner.basicTone")}</Label>
                  <Select value={selectedTone} onValueChange={setSelectedTone}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="professional">professional</SelectItem>
                      <SelectItem value="friendly">friendly</SelectItem>
                      <SelectItem value="educational">educational</SelectItem>
                      <SelectItem value="bold">bold</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>{t("planner.language")}</Label>
                  <Select value={language} onValueChange={setLanguage}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="fr">{t("languages.fr")}</SelectItem>
                      <SelectItem value="en">{t("languages.en")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label>{t("planner.postLength.label")}</Label>
                <Select value={postLength} onValueChange={(value) => setPostLength(value as PostLength)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="short">{t("planner.postLength.short")}</SelectItem>
                    <SelectItem value="medium">{t("planner.postLength.medium")}</SelectItem>
                    <SelectItem value="long">{t("planner.postLength.long")}</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  {t("planner.postLength.hint")}
                </p>
              </div>

              <div className="space-y-2">
                <Label>{t("planner.additionalInstructions")}</Label>
                <Textarea
                  value={additionalInstructions}
                  onChange={(e) => setAdditionalInstructions(e.target.value)}
                  placeholder={t("planner.instructionsPlaceholder")}
                  rows={3}
                />
              </div>

              <div className="space-y-3">
                <Label>{t("planner.examples.title")}</Label>
                <p className="text-xs text-muted-foreground">
                  {t("planner.examples.description")}
                </p>
                <div className="flex gap-2">
                  <Select value={newExampleType} onValueChange={(v) => setNewExampleType(v as "text" | "url" | "video")}>
                    <SelectTrigger className="w-[140px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="text">
                        <div className="flex items-center gap-2">
                          <FileText className="h-3 w-3" />
                          {t("planner.examples.typeText")}
                        </div>
                      </SelectItem>
                      <SelectItem value="url">
                        <div className="flex items-center gap-2">
                          <Link2 className="h-3 w-3" />
                          {t("planner.examples.typeUrl")}
                        </div>
                      </SelectItem>
                      <SelectItem value="video">
                        <div className="flex items-center gap-2">
                          <Video className="h-3 w-3" />
                          {t("planner.examples.typeVideo")}
                        </div>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <Input
                    value={newExampleContent}
                    onChange={(e) => setNewExampleContent(e.target.value)}
                    placeholder={
                      newExampleType === "text"
                        ? t("planner.examples.placeholderText")
                        : newExampleType === "url"
                        ? t("planner.examples.placeholderUrl")
                        : t("planner.examples.placeholderVideo")
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addExample();
                      }
                    }}
                    className="flex-1"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={addExample}
                    aria-label={t("planner.examples.add")}
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
                {examples.length > 0 && (
                  <div className="space-y-2">
                    {examples.map((example, index) => (
                      <div key={index} className="flex items-center gap-2 rounded-md border bg-muted/20 px-3 py-2">
                        {example.type === "text" && <FileText className="h-3 w-3 shrink-0 text-muted-foreground" />}
                        {example.type === "url" && <Link2 className="h-3 w-3 shrink-0 text-muted-foreground" />}
                        {example.type === "video" && <Video className="h-3 w-3 shrink-0 text-muted-foreground" />}
                        <span className="flex-1 truncate text-xs">{example.content}</span>
                        <Badge variant="secondary" className="text-[10px] shrink-0">
                          {example.type === "text" ? t("planner.examples.typeText") : example.type === "url" ? t("planner.examples.typeUrl") : t("planner.examples.typeVideo")}
                        </Badge>
                        <button
                          type="button"
                          onClick={() => removeExample(index)}
                          aria-label={t("planner.examples.remove")}
                          className="shrink-0 rounded-sm text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <X className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-md border bg-muted/30 p-3 text-sm">
                {t("planner.estimation", { slots: estimatedSlots, platforms: targetPlatforms.length, total: estimatedSlots * targetPlatforms.length })}
                {plannerMode === "simple" && simpleTimeSlotsPreview && (
                  <div className="mt-2 space-y-1">
                    <p className="text-xs text-muted-foreground">{t("planner.dailySchedule")}</p>
                    <div className="flex flex-wrap gap-1">
                      {simpleTimeSlotsPreview.map((slot) => (
                        <Badge key={`summary-${slot}`} variant="secondary" className="font-mono text-[11px]">
                          {slot}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <Button onClick={handleGenerate} disabled={loading} className="w-full">
                <Loader2 className={"mr-2 h-4 w-4 animate-spin" + (loading ? "" : " hidden")} />
                <span className={loading ? "" : " hidden"}>{t("planner.generating")}</span>
                <Sparkles className={"mr-2 h-4 w-4" + (loading ? " hidden" : "")} />
                <span className={loading ? " hidden" : ""}>{t("planner.generate")}</span>
              </Button>
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader>
              <CardTitle>{t("planner.preview.title")}</CardTitle>
              <CardDescription>
                {t("planner.preview.description")}
              </CardDescription>
            </CardHeader>
            <CardContent className="max-h-[70vh] space-y-3 overflow-y-auto pr-1">
              {plannedPosts.length === 0 ? (
                <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                  {t("planner.preview.empty")}
                </div>
              ) : (
                plannedPosts.map((post) => {
                  const planning = post.metadata?.planning;
                  const displayTheme = normalizeText(planning?.theme || t("planner.dialog.theme"));
                  const displayAngle = normalizeText(planning?.angle || "");
                  const displayContent = normalizeText(post.content || "");
                  const normalizedTheme = displayTheme.toLowerCase();
                  const hasRepeatedTheme = normalizedTheme
                    ? repeatedThemeKeys.has(normalizedTheme)
                    : false;
                  const isExpanded = expandedPosts.has(post.id);
                  const isPlaceholderContent = displayContent.startsWith("[AUTO_GENERATE]");
                  const isLongContent = !isPlaceholderContent && displayContent.length > 220;
                  return (
                    <div key={post.id} className="rounded-lg border bg-card p-4 shadow-sm">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-muted-foreground tabular-nums">
                          {new Date(post.scheduled_at).toLocaleString("fr-FR", {
                            weekday: "short",
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                        <div className="flex items-center gap-1">
                          <Badge variant="outline">{post.platform}</Badge>
                          <Badge variant="secondary">{post.status.replaceAll("_", " ")}</Badge>
                        </div>
                      </div>
                      <div className="mb-2 flex flex-wrap items-center gap-1">
                        <Badge variant="secondary">{planning?.postType || "post"}</Badge>
                        {post.tone && <Badge variant="outline">{post.tone}</Badge>}
                        {hasRepeatedTheme && (
                          <Badge variant="destructive">{t("planner.preview.repeatBadge")}</Badge>
                        )}
                      </div>
                      <p className="break-words font-semibold leading-snug">{displayTheme}</p>
                      {displayAngle && (
                        <p className="mt-1 break-words text-sm text-muted-foreground">{displayAngle}</p>
                      )}
                      <div className="mt-3 rounded-md bg-muted/40 p-3">
                        {isPlaceholderContent ? (
                          <p className="flex items-start gap-2 text-sm italic text-muted-foreground">
                            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            {t("planner.preview.contentAtPublish")}
                          </p>
                        ) : (
                          <p
                            className={`whitespace-pre-wrap break-words text-sm leading-relaxed ${
                              isExpanded || !isLongContent ? "" : "line-clamp-4"
                            }`}
                          >
                            {displayContent}
                          </p>
                        )}
                        {isLongContent && (
                          <button
                            type="button"
                            onClick={() => togglePostExpanded(post.id)}
                            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                            aria-expanded={isExpanded}
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                                {t("planner.preview.showLess")}
                              </>
                            ) : (
                              <>
                                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                                {t("planner.preview.showMore")}
                              </>
                            )}
                          </button>
                        )}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openManualEditDialog(post)}
                        >
                          <PencilLine className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                          {t("planner.preview.editManual")}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openRefineDialog(post)}
                        >
                          <Wand2 className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                          {t("planner.preview.editPrompt")}
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}

              {plannedPosts.length > 0 && (
                <Button variant="outline" className="w-full" onClick={() => router.push("/schedule")}>
                  <Calendar className="mr-2 h-4 w-4" />
                  {t("common.openCalendar")}
                </Button>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog
        open={Boolean(manualEditPostId)}
        onOpenChange={(open) => {
          if (!open) closeManualEditDialog();
        }}
      >
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("planner.dialog.manualEditTitle")}</DialogTitle>
            <DialogDescription>
              {t("planner.dialog.manualEditDescription")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t("planner.dialog.theme")}</Label>
              <Textarea
                value={manualTheme}
                onChange={(e) => setManualTheme(e.target.value)}
                rows={2}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("planner.dialog.angle")}</Label>
              <Textarea
                value={manualAngle}
                onChange={(e) => setManualAngle(e.target.value)}
                rows={2}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("planner.dialog.objective")}</Label>
              <Textarea
                value={manualObjective}
                onChange={(e) => setManualObjective(e.target.value)}
                rows={2}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("planner.dialog.postContent")}</Label>
              <Textarea
                value={manualContent}
                onChange={(e) => setManualContent(e.target.value)}
                rows={7}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => closeManualEditDialog()} disabled={savingManualEdit}>
              {t("common.cancel")}
            </Button>
            <Button onClick={handleSaveManualEdit} disabled={savingManualEdit}>
              <Loader2 className={"mr-2 h-4 w-4 animate-spin" + (savingManualEdit ? "" : " hidden")} />
              <span className={savingManualEdit ? "" : " hidden"}>{t("common.saving")}</span>
              <span className={savingManualEdit ? " hidden" : ""}>{t("common.save")}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(refinePostId)}
        onOpenChange={(open) => {
          if (!open) closeRefineDialog();
        }}
      >
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("planner.dialog.promptEditTitle")}</DialogTitle>
            <DialogDescription>
              {t("planner.dialog.promptEditDescription")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t("planner.dialog.modificationType")}</Label>
              <Select value={refineMode} onValueChange={(value) => setRefineMode(value as RefineMode)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="idea">{t("planner.dialog.ideaOnly")}</SelectItem>
                  <SelectItem value="post">{t("planner.dialog.postOnly")}</SelectItem>
                  <SelectItem value="both">{t("planner.dialog.ideaAndPost")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{t("planner.dialog.instruction")}</Label>
              <Textarea
                value={refinePrompt}
                onChange={(e) => setRefinePrompt(e.target.value)}
                placeholder={t("planner.dialog.instructionPlaceholder")}
                rows={5}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => closeRefineDialog()} disabled={refining}>
              {t("common.cancel")}
            </Button>
            <Button onClick={handleRefineWithPrompt} disabled={refining}>
              <Loader2 className={"mr-2 h-4 w-4 animate-spin" + (refining ? "" : " hidden")} />
              <span className={refining ? "" : " hidden"}>{t("common.inProgress")}</span>
              <span className={refining ? " hidden" : ""}>{t("common.apply")}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
