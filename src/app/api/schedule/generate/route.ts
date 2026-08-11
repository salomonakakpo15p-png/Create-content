import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { generateText } from "@/llm/client";
import { runPipeline } from "@/lib/agents/orchestrator";
import { reformatContentForPlatform } from "@/lib/publishing/format";
import {
  normalizePostLength,
  type PostLengthPreset,
} from "@/lib/publishing/platform-limits";
import { getAppConfig } from "@/lib/config";
import { sendPlanCreatedNotification } from "@/lib/notifications/telegram";
import {
  findValidationChannel,
  type ChannelRecord,
} from "@/lib/publishing/providers";

type Frequency = "daily" | "every_2_days" | "every_3_days" | "weekdays" | "custom_weekdays";
type ApprovalMode = "per_post" | "weekly" | "monthly";
type GenerationMode = "now" | "at_publish";
const SUPPORTED_PLATFORMS = ["telegram", "linkedin", "x", "facebook", "instagram"] as const;
type SupportedPlatform = (typeof SUPPORTED_PLATFORMS)[number];

interface PlanItem {
  theme: string;
  postType: string;
  angle: string;
  tone: string;
  objective: string;
}

interface ScheduleRequestBody {
  brandId: string;
  niche?: string;
  language?: string;
  tone?: string;
  platform?: string; // backward compatibility
  platforms?: string[];
  additionalInstructions?: string;
  plannerMode?: "simple" | "advanced";
  startDate?: string;
  endDate?: string;
  periodDays?: number;
  frequency?: Frequency;
  weekdays?: number[];
  postsPerDay?: number;
  firstPostTime?: string;
  intervalMinutes?: number;
  timeSlots?: string[];
  approvalMode?: ApprovalMode;
  generationMode?: GenerationMode;
  postLength?: PostLengthPreset;
  count?: number; // backward compatibility
  examples?: Array<{ type: "text" | "url" | "video"; content: string }>;
}

interface ScheduledPostRow {
  id: string;
  brand_id: string;
  content: string;
  niche: string | null;
  tone: string | null;
  platform: string;
  scheduled_at: string;
  status: string;
  metadata: Record<string, unknown> | null;
}

interface SourceRow {
  name: string;
  type: string;
  category: string;
  url: string;
}

interface ExistingScheduledRow {
  metadata: Record<string, unknown> | null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function parseDateOnly(value?: string): Date | null {
  if (!value) return null;
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed;
}

function formatDateOnly(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getTomorrowDateOnly(): Date {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  d.setDate(d.getDate() + 1);
  return d;
}

function sanitizeTimeSlots(input?: string[]): string[] {
  const fallback = ["09:00"];
  if (!Array.isArray(input) || input.length === 0) return fallback;

  const normalized = input
    .map((slot) => slot.trim())
    .filter((slot) => /^([01]\d|2[0-3]):([0-5]\d)$/.test(slot));

  const unique = [...new Set(normalized)].sort();
  return unique.length > 0 ? unique : fallback;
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
  firstPostTime: string,
  intervalMinutes: number,
  postsPerDay: number
): string[] | null {
  const startMinutes = parseTimeToMinutes(firstPostTime);
  if (startMinutes === null) return null;

  const safePostsPerDay = clamp(postsPerDay, 1, 6);
  const safeInterval = clamp(intervalMinutes, 15, 720);
  const slots: string[] = [];

  for (let index = 0; index < safePostsPerDay; index += 1) {
    const totalMinutes = startMinutes + index * safeInterval;
    if (totalMinutes > 23 * 60 + 59) return null;
    slots.push(formatMinutesToTime(totalMinutes));
  }

  return slots;
}

function sanitizeWeekdays(input?: number[]): number[] {
  const fallback = [1, 2, 3, 4, 5];
  if (!Array.isArray(input) || input.length === 0) return fallback;
  const normalized = [...new Set(input.map((n) => Math.trunc(n)).filter((n) => n >= 0 && n <= 6))].sort();
  return normalized.length > 0 ? normalized : fallback;
}

function matchesFrequency(date: Date, startDate: Date, frequency: Frequency, weekdays: number[]): boolean {
  const day = date.getDay(); // 0=Sun

  if (frequency === "daily") return true;
  if (frequency === "every_2_days") {
    const diff = Math.floor((date.getTime() - startDate.getTime()) / (24 * 60 * 60 * 1000));
    return diff % 2 === 0;
  }
  if (frequency === "every_3_days") {
    const diff = Math.floor((date.getTime() - startDate.getTime()) / (24 * 60 * 60 * 1000));
    return diff % 3 === 0;
  }
  if (frequency === "weekdays") {
    return day >= 1 && day <= 5;
  }
  return weekdays.includes(day);
}

function computeSlots(
  startDate: Date,
  endDate: Date,
  frequency: Frequency,
  weekdays: number[],
  postsPerDay: number,
  timeSlots: string[]
): Date[] {
  const slots: Date[] = [];

  for (let day = new Date(startDate); day <= endDate; day.setDate(day.getDate() + 1)) {
    if (!matchesFrequency(day, startDate, frequency, weekdays)) continue;

    for (let i = 0; i < postsPerDay; i++) {
      const time = timeSlots[i % timeSlots.length];
      const [hour, minute] = time.split(":").map((v) => parseInt(v, 10));
      const slot = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute, 0, 0);
      slots.push(slot);
    }
  }

  return slots.sort((a, b) => a.getTime() - b.getTime());
}

function getIsoWeekKey(date: Date): string {
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((utc.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function getMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function getApprovalGroupKey(date: Date, mode: ApprovalMode): string {
  if (mode === "weekly") return getIsoWeekKey(date);
  if (mode === "monthly") return getMonthKey(date);
  return date.toISOString();
}

function safeExtractJsonArray(text: string): unknown[] | null {
  const match = text.match(/\[[\s\S]*\]/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function toNonEmptyString(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function normalizePlatformValue(platform: string): SupportedPlatform | null {
  const normalized = platform.trim().toLowerCase();
  const mapped = normalized === "twitter" ? "x" : normalized;
  return SUPPORTED_PLATFORMS.includes(mapped as SupportedPlatform)
    ? (mapped as SupportedPlatform)
    : null;
}

function sanitizePlatforms(input: unknown): SupportedPlatform[] {
  if (!Array.isArray(input)) return [];

  const normalized = input
    .map((item) => (typeof item === "string" ? normalizePlatformValue(item) : null))
    .filter((item): item is SupportedPlatform => Boolean(item));

  return [...new Set(normalized)];
}

function sanitizeTonePool(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const tones = input
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
  return [...new Set(tones)];
}

function normalizeTextKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function buildSourceHints(rows: SourceRow[]): string[] {
  return rows
    .map((row) => {
      const name = row.name?.trim() || "Unnamed source";
      const category = row.category?.trim() || "general";
      const type = row.type?.trim() || "website";
      const url = row.url?.trim() || "";
      return `${name} [${category}/${type}]${url ? ` - ${url}` : ""}`;
    })
    .filter(Boolean)
    .slice(0, 12);
}

function extractRecentThemes(rows: ExistingScheduledRow[]): string[] {
  const seen = new Set<string>();
  const themes: string[] = [];

  for (const row of rows) {
    const planning = row.metadata?.planning;
    if (!planning || typeof planning !== "object") continue;
    const theme = (planning as Record<string, unknown>).theme;
    if (typeof theme !== "string" || !theme.trim()) continue;
    const normalized = normalizeTextKey(theme);
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    themes.push(theme.trim());
    if (themes.length >= 30) break;
  }

  return themes;
}

function enforcePlanDiversity(planItems: PlanItem[], avoidThemes: string[]): PlanItem[] {
  const objectivePool = [
    "Educate and engage",
    "Build authority",
    "Spark discussion",
    "Drive conversion",
    "Increase trust",
  ];
  const reserved = new Set(avoidThemes.map((theme) => normalizeTextKey(theme)));
  const usedInPlan = new Set<string>();

  return planItems.map((item, index) => {
    let nextTheme = item.theme.trim() || `Theme ${index + 1}`;
    let nextThemeKey = normalizeTextKey(nextTheme);
    let suffix = 1;

    while (!nextThemeKey || reserved.has(nextThemeKey) || usedInPlan.has(nextThemeKey)) {
      suffix += 1;
      nextTheme = `${item.theme || "Theme"} - variante ${index + 1}.${suffix}`;
      nextThemeKey = normalizeTextKey(nextTheme);
    }

    let nextAngle = item.angle.trim() || `Practical angle ${index + 1}`;
    const nextAngleKey = normalizeTextKey(nextAngle);
    if (!nextAngleKey || nextAngleKey === nextThemeKey) {
      nextAngle = `${nextAngle || "Practical angle"} focused on execution`;
    }

    usedInPlan.add(nextThemeKey);

    return {
      ...item,
      theme: nextTheme,
      angle: nextAngle,
      objective: item.objective.trim() || objectivePool[index % objectivePool.length],
    };
  });
}

function applyToneVariation(planItems: PlanItem[], tonePool: string[], fallbackTone: string): PlanItem[] {
  const pool = [...new Set([...tonePool, fallbackTone].map((tone) => tone.trim()).filter(Boolean))];
  if (pool.length === 0) {
    return planItems.map((item) => ({ ...item, tone: fallbackTone }));
  }

  let previous = "";
  let cursor = 0;

  return planItems.map((item) => {
    const suggested = item.tone?.trim();
    let selected = suggested && pool.includes(suggested) ? suggested : pool[cursor % pool.length];

    if (pool.length > 1 && selected === previous) {
      const alternative = pool.find((tone) => tone !== previous);
      if (alternative) {
        selected = alternative;
      }
    }

    previous = selected;
    cursor += 1;

    return {
      ...item,
      tone: selected,
    };
  });
}

function normalizePlanItems(raw: unknown[] | null, count: number, fallbackTone: string): PlanItem[] {
  const fallback: PlanItem[] = Array.from({ length: count }, (_, index) => ({
    theme: `Theme ${index + 1}`,
    postType: "post",
    angle: "Practical insight",
    tone: fallbackTone,
    objective: "Educate and engage",
  }));

  if (!raw || raw.length === 0) return fallback;

  return Array.from({ length: count }, (_, index) => {
    const candidate = raw[index];
    if (!candidate || typeof candidate !== "object") return fallback[index];

    const record = candidate as Record<string, unknown>;
    return {
      theme: toNonEmptyString(record.theme, fallback[index].theme),
      postType: toNonEmptyString(record.postType, fallback[index].postType),
      angle: toNonEmptyString(record.angle, fallback[index].angle),
      tone: toNonEmptyString(record.tone, fallback[index].tone),
      objective: toNonEmptyString(record.objective, fallback[index].objective),
    };
  });
}

async function buildEditorialPlan(params: {
  brandName: string;
  brandDescription: string;
  niche: string;
  audience: string;
  language: string;
  baseTone: string;
  tonePool: string[];
  platforms: SupportedPlatform[];
  slotsCount: number;
  sourceHints: string[];
  recentThemesToAvoid: string[];
  additionalInstructions?: string;
  examples?: Array<{ type: "text" | "url" | "video"; content: string }>;
}): Promise<PlanItem[]> {
  const systemPrompt = `You are an editorial planning agent.
Return ONLY a valid JSON array with exactly ${params.slotsCount} items.
Each item must have: theme, postType, angle, tone, objective.`;

  const examplesSection = params.examples && params.examples.length > 0
    ? `\nExamples to analyze and draw inspiration from (adapt the style, tone, and format):
${params.examples.map((ex, i) => `[Example ${i + 1} - ${ex.type}]: ${ex.content}`).join("\n")}\n`
    : "";

  const prompt = `Create an editorial plan for scheduled social posts.

Brand: ${params.brandName}
Description: ${params.brandDescription || "N/A"}
Niche: ${params.niche}
Audience: ${params.audience}
Language: ${params.language}
Base tone: ${params.baseTone}
Tone pool: ${params.tonePool.join(", ") || params.baseTone}
Platforms: ${params.platforms.join(", ")}
Number of slots: ${params.slotsCount}
Source hints:
${params.sourceHints.length > 0 ? params.sourceHints.map((source) => `- ${source}`).join("\n") : "- none"}
Recent themes to avoid:
${params.recentThemesToAvoid.length > 0 ? params.recentThemesToAvoid.map((theme) => `- ${theme}`).join("\n") : "- none"}
${examplesSection}${params.additionalInstructions ? `Additional constraints: ${params.additionalInstructions}` : ""}

Requirements:
- Vary themes across the plan
- Vary tones across the plan, avoid repeating the same tone consecutively
- Avoid duplicate and near-duplicate themes/angles
- Reuse source hints whenever relevant, do not stay generic
- Do not reuse recent themes listed above
- Balance educational, authority, engagement, and conversion objectives
- Keep each item concise and actionable
- When examples are provided, analyze their style, structure, and engagement patterns to inform your planning`;

  const response = await generateText({
    prompt,
    systemPrompt,
    taskType: "planning",
  });
  const rawArray = safeExtractJsonArray(response.text);
  return normalizePlanItems(rawArray, params.slotsCount, params.baseTone || "professional");
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json()) as ScheduleRequestBody;

  if (!body.brandId) {
    return NextResponse.json({ error: "brandId is required" }, { status: 400 });
  }

  const frequency: Frequency = body.frequency || "daily";
  const approvalMode: ApprovalMode = body.approvalMode || "per_post";
  const generationMode: GenerationMode = body.generationMode || "at_publish";
  const postLength = normalizePostLength(body.postLength);
  const plannerMode = body.plannerMode || "advanced";

  const start = parseDateOnly(body.startDate) || getTomorrowDateOnly();

  let periodDays = typeof body.periodDays === "number" ? Math.trunc(body.periodDays) : 0;
  if (!periodDays && typeof body.count === "number" && body.count > 0) {
    // Legacy support: old UI passed only count
    periodDays = body.count;
  }
  periodDays = clamp(periodDays || 14, 1, 365);

  const endFromBody = parseDateOnly(body.endDate);
  const end = endFromBody || new Date(start.getFullYear(), start.getMonth(), start.getDate() + periodDays - 1);

  const postsPerDay = clamp(Math.trunc(body.postsPerDay || 1), 1, 6);
  const firstPostTime =
    typeof body.firstPostTime === "string" && parseTimeToMinutes(body.firstPostTime.trim()) !== null
      ? body.firstPostTime.trim()
      : "09:00";

  const intervalMinutes =
    typeof body.intervalMinutes === "number" && Number.isFinite(body.intervalMinutes)
      ? clamp(Math.trunc(body.intervalMinutes), 15, 720)
      : null;

  let timeSlots = sanitizeTimeSlots(body.timeSlots);
  const hasManualTimeSlots = Array.isArray(body.timeSlots) && body.timeSlots.length > 0;

  if (!hasManualTimeSlots && intervalMinutes !== null) {
    const generatedSlots = buildIntervalTimeSlots(firstPostTime, intervalMinutes, postsPerDay);
    if (!generatedSlots) {
      return NextResponse.json(
        { error: "Invalid interval/time. Reduce posts per day or interval." },
        { status: 400 }
      );
    }
    timeSlots = generatedSlots;
  }

  const weekdays = sanitizeWeekdays(body.weekdays);

  const slots = computeSlots(start, end, frequency, weekdays, postsPerDay, timeSlots);
  const maxSlots = generationMode === "now" ? 24 : 180;

  if (slots.length === 0) {
    return NextResponse.json(
      { error: "No slots generated. Adjust period/frequency/time settings." },
      { status: 400 }
    );
  }

  if (slots.length > maxSlots) {
    return NextResponse.json(
      {
        error: `Too many slots (${slots.length}). Maximum allowed for mode ${generationMode} is ${maxSlots}.`,
      },
      { status: 400 }
    );
  }

  const { data: brand, error: brandError } = await supabase
    .from("brands")
    .select("*")
    .eq("id", body.brandId)
    .single();

  if (brandError || !brand) {
    return NextResponse.json({ error: "Brand not found" }, { status: 404 });
  }

  try {
    const selectedNiche =
      body.niche ||
      ((brand.niches as string[] | null)?.[0] || "General");
    const baseTone = body.tone || brand.tone || "professional";
    const language = body.language || "fr";
    const brandPlatforms = sanitizePlatforms(brand.platforms);
    const requestedPlatforms = sanitizePlatforms(body.platforms);
    const legacyPlatform = typeof body.platform === "string" ? normalizePlatformValue(body.platform) : null;
    const targetPlatforms = requestedPlatforms.length > 0
      ? requestedPlatforms
      : legacyPlatform
        ? [legacyPlatform]
        : brandPlatforms;

    if (targetPlatforms.length === 0) {
      return NextResponse.json(
        {
          error:
            "Aucune plateforme supportee detectee pour cette marque. Configure au moins telegram/linkedin/x/facebook/instagram.",
        },
        { status: 400 }
      );
    }

    const totalRows = slots.length * targetPlatforms.length;
    const maxRows = generationMode === "now" ? 180 : 1000;
    if (totalRows > maxRows) {
      return NextResponse.json(
        {
          error: `Too many generated posts (${totalRows}). Maximum allowed for mode ${generationMode} is ${maxRows}.`,
        },
        { status: 400 }
      );
    }

    const brandTonePool = sanitizeTonePool(brand.tones);
    let tonePool = [...new Set([...brandTonePool, baseTone].filter(Boolean))];
    if (tonePool.length < 2) {
      tonePool = [...new Set([baseTone, "friendly", "educational", "bold"].filter(Boolean))];
    }

    const [sourcesRes, existingRes] = await Promise.all([
      supabase
        .from("sources")
        .select("name, type, category, url")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .limit(12),
      supabase
        .from("scheduled_posts")
        .select("metadata")
        .eq("user_id", user.id)
        .eq("brand_id", body.brandId)
        .order("scheduled_at", { ascending: false })
        .limit(180),
    ]);

    const sourceHints = buildSourceHints((sourcesRes.data || []) as SourceRow[]);
    const recentThemesToAvoid = extractRecentThemes((existingRes.data || []) as ExistingScheduledRow[]);

    const plannedItems = await buildEditorialPlan({
      brandName: brand.name,
      brandDescription: brand.description || "",
      niche: selectedNiche,
      audience: brand.audience || "General audience",
      language,
      baseTone,
      tonePool,
      platforms: targetPlatforms,
      slotsCount: slots.length,
      sourceHints,
      recentThemesToAvoid,
      additionalInstructions: body.additionalInstructions,
      examples: body.examples,
    });
    const planItems = enforcePlanDiversity(
      applyToneVariation(plannedItems, tonePool, baseTone),
      recentThemesToAvoid
    );

    const planId = crypto.randomUUID();
    const rowsToInsert: Array<Record<string, unknown>> = [];

    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      const planItem = planItems[i];
      const approvalGroupKey = getApprovalGroupKey(slot, approvalMode);
      const crossPostGroupId = crypto.randomUUID();

      let baseContent = `[AUTO_GENERATE] ${planItem.theme}`;
      let basePipelineMeta: Record<string, unknown> | null = null;

      if (generationMode === "now") {
        const themedInstructions = [
          body.additionalInstructions || "",
          `Theme: ${planItem.theme}`,
          `Post type: ${planItem.postType}`,
          `Angle: ${planItem.angle}`,
          `Objective: ${planItem.objective}`,
        ]
          .filter(Boolean)
          .join("\n");

        const pipelineResult = await runPipeline(
          {
            brandName: brand.name,
            brandDescription: brand.description || "",
            tone: planItem.tone || baseTone,
            niche: selectedNiche,
            audience: brand.audience || "General audience",
            platforms: targetPlatforms,
            language,
            additionalInstructions: themedInstructions,
            userId: user.id,
            postLength,
          },
          1
        );

        baseContent = pipelineResult.posts[0] || baseContent;
        basePipelineMeta = {
          strategy: pipelineResult.strategy,
          research: pipelineResult.research,
          visual: pipelineResult.visual,
          quality: pipelineResult.quality,
          generated_at: new Date().toISOString(),
        };
      }

      const platformContentEntries = await Promise.all(
        targetPlatforms.map(async (platform) => {
          if (generationMode !== "now") {
            return { platform, content: baseContent };
          }

          const adapted = await reformatContentForPlatform({
            baseContent,
            platform,
            language,
            tone: planItem.tone || baseTone,
            additionalInstructions: body.additionalInstructions,
            postLength,
          });

          return { platform, content: adapted };
        })
      );

      for (const entry of platformContentEntries) {
        rowsToInsert.push({
          user_id: user.id,
          brand_id: body.brandId,
          content: entry.content,
          niche: selectedNiche,
          tone: planItem.tone || baseTone,
          platform: entry.platform,
          scheduled_at: slot.toISOString(),
          // Le post attend son jour de publication : le texte sera rédigé
          // par le cron puis envoyé en validation (pending_approval) avant
          // toute publication.
          status: "scheduled",
          metadata: {
            planning: {
              planId,
              index: i + 1,
              slotsTotal: slots.length,
              crossPostGroupId,
              theme: planItem.theme,
              postType: planItem.postType,
              angle: planItem.angle,
              objective: planItem.objective,
              baseTone,
              tonePool,
              approvalMode,
              approvalGroupKey,
              generationMode,
              postLength,
              frequency,
              startDate: formatDateOnly(start),
              endDate: formatDateOnly(end),
              timeSlots,
              postsPerDay,
              weekdays,
              language,
              plannerMode,
              firstPostTime,
              intervalMinutes,
              platforms: targetPlatforms,
              platform: entry.platform,
              sourceHints,
              recentThemesToAvoid,
            },
            pipeline: basePipelineMeta,
            provider: generationMode === "now" ? "multi-agent" : "planning-only",
            crosspost: {
              group_id: crossPostGroupId,
              platforms: targetPlatforms,
            },
            generated_at: new Date().toISOString(),
          },
        });
      }
    }

    const { data: inserted, error: insertError } = await supabase
      .from("scheduled_posts")
      .insert(rowsToInsert)
      .select("*");

    if (insertError) {
      throw new Error(insertError.message);
    }

    const createdPosts = (inserted || []) as ScheduledPostRow[];

    if (approvalMode !== "per_post" && createdPosts.length > 0) {
      const grouped = new Map<string, number>();

      for (const post of createdPosts) {
        const planning = (post.metadata?.planning as Record<string, unknown> | undefined) || {};
        const key = typeof planning.approvalGroupKey === "string" ? planning.approvalGroupKey : "unknown";
        grouped.set(key, (grouped.get(key) || 0) + 1);
      }

      const notifications = Array.from(grouped.entries()).map(([groupKey, total]) => ({
        user_id: user.id,
        type: "approval_required",
        title: "Approval required",
        message:
          approvalMode === "weekly"
            ? `${total} scheduled posts are ready for week ${groupKey}.`
            : `${total} scheduled posts are ready for period ${groupKey}.`,
        data: {
          brandId: body.brandId,
          planId,
          approvalMode,
          approvalGroupKey: groupKey,
          total,
        },
      }));

      await supabase.from("notifications").insert(notifications);
    }

    // Message d'information sur le canal de validation (best effort) :
    // les textes seront rédigés puis envoyés pour validation le jour J.
    if (createdPosts.length > 0) {
      const { data: channelRows } = await supabase
        .from("channels")
        .select("*")
        .eq("brand_id", body.brandId);

      const validationChannel = findValidationChannel(
        (channelRows || []) as ChannelRecord[]
      );

      if (validationChannel) {
        const origin = getAppConfig().publicUrl || new URL(request.url).origin;
        const notifyResult = await sendPlanCreatedNotification({
          channel: validationChannel,
          brandName: brand.name,
          total: createdPosts.length,
          startDate: formatDateOnly(start),
          endDate: formatDateOnly(end),
          appUrl: `${origin}/schedule`,
        });

        if (!notifyResult.ok) {
          console.warn("[Schedule] Telegram plan notification failed:", notifyResult.error);
        }
      }
    }

    return NextResponse.json({
      posts: createdPosts.map((post) => ({
        ...post,
        brand_name: brand.name,
      })),
      summary: {
        total: createdPosts.length,
        startDate: formatDateOnly(start),
        endDate: formatDateOnly(end),
        frequency,
        postsPerDay,
        approvalMode,
        generationMode,
      },
    });
  } catch (error) {
    console.error("[Schedule] Generation error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Generation failed" },
      { status: 500 }
    );
  }
}
