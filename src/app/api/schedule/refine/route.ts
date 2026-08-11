import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { generateText } from "@/llm/client";

type RefineMode = "idea" | "post" | "both";

interface RefineBody {
  scheduledPostId?: string;
  mode?: RefineMode;
  instruction?: string;
}

interface ScheduledPostRow {
  id: string;
  content: string;
  platform: string;
  tone: string | null;
  status: string;
  scheduled_at: string;
  metadata: Record<string, unknown> | null;
}

function extractPlanning(meta: Record<string, unknown> | null): Record<string, unknown> {
  if (!meta) return {};
  const planning = meta.planning;
  if (planning && typeof planning === "object") {
    return planning as Record<string, unknown>;
  }
  return {};
}

function cleanString(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function safeExtractJsonObject(text: string): Record<string, unknown> | null {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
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

  const body = (await request.json()) as RefineBody;
  const scheduledPostId = body.scheduledPostId?.trim();
  const mode: RefineMode = body.mode || "both";
  const instruction = body.instruction?.trim() || "";

  if (!scheduledPostId) {
    return NextResponse.json({ error: "scheduledPostId is required" }, { status: 400 });
  }

  if (!instruction) {
    return NextResponse.json({ error: "instruction is required" }, { status: 400 });
  }

  if (!["idea", "post", "both"].includes(mode)) {
    return NextResponse.json({ error: "Invalid mode" }, { status: 400 });
  }

  const { data: row, error: rowError } = await supabase
    .from("scheduled_posts")
    .select("id, content, platform, tone, status, scheduled_at, metadata")
    .eq("id", scheduledPostId)
    .single();

  if (rowError || !row) {
    return NextResponse.json({ error: "Scheduled post not found" }, { status: 404 });
  }

  const post = row as ScheduledPostRow;
  const planning = extractPlanning(post.metadata);

  const currentTheme = cleanString(planning.theme, "Untitled idea");
  const currentPostType = cleanString(planning.postType, "post");
  const currentAngle = cleanString(planning.angle, "");
  const currentObjective = cleanString(planning.objective, "");
  const currentTone = cleanString(post.tone || planning.tone, "professional");
  const currentLanguage = cleanString(planning.language, "fr");

  try {
    let nextTheme = currentTheme;
    let nextPostType = currentPostType;
    let nextAngle = currentAngle;
    let nextObjective = currentObjective;
    let nextContent = post.content;

    if (mode === "post") {
      const response = await generateText({
        taskType: "content",
        temperature: 0.7,
        systemPrompt:
          "You are a social media editor. Rewrite the post according to user instruction while preserving factual meaning. Return only the final post text.",
        prompt: `Rewrite this scheduled post.

Language: ${currentLanguage}
Platform: ${post.platform}
Tone: ${currentTone}
Current idea: ${currentTheme}
Current angle: ${currentAngle || "N/A"}
Current objective: ${currentObjective || "N/A"}

User instruction:
${instruction}

Current post:
"""${post.content}"""

Rules:
- Keep meaning consistent unless user instruction explicitly requests a directional shift.
- Keep it actionable and readable.
- Do not output explanations.
- Output only the final post text.`,
      });

      const rewritten = response.text.trim();
      if (rewritten) {
        nextContent = rewritten;
      }
    } else {
      const response = await generateText({
        taskType: "planning",
        temperature: 0.8,
        systemPrompt: `You are an editorial planner and copy editor.
Return ONLY a valid JSON object with this shape:
{
  "theme": "string",
  "postType": "string",
  "angle": "string",
  "objective": "string",
  "content": "string"
}`,
        prompt: `Improve this scheduled social post idea according to the user instruction.

Language: ${currentLanguage}
Platform: ${post.platform}
Tone: ${currentTone}

Current item:
- Theme: ${currentTheme}
- Post type: ${currentPostType}
- Angle: ${currentAngle || "N/A"}
- Objective: ${currentObjective || "N/A"}
- Content: ${post.content}

User instruction:
${instruction}

Mode: ${mode}

Rules:
- If mode is "idea", keep content close to current content while improving planning fields.
- If mode is "both", improve planning fields and rewrite content consistently.
- Keep it concrete, non-generic, and ready to publish.
- Avoid repeating vague phrases.
- Return only JSON.`,
      });

      const parsed = safeExtractJsonObject(response.text);
      if (!parsed) {
        throw new Error("Refine response parsing failed");
      }

      nextTheme = cleanString(parsed.theme, nextTheme);
      nextPostType = cleanString(parsed.postType, nextPostType);
      nextAngle = cleanString(parsed.angle, nextAngle);
      nextObjective = cleanString(parsed.objective, nextObjective);

      if (mode === "both") {
        nextContent = cleanString(parsed.content, nextContent);
      }
    }

    const nextMetadata: Record<string, unknown> = {
      ...(post.metadata || {}),
      planning: {
        ...planning,
        theme: nextTheme,
        postType: nextPostType,
        angle: nextAngle,
        objective: nextObjective,
      },
      refinement: {
        mode,
        instruction,
        refined_at: new Date().toISOString(),
      },
    };

    const { data: updated, error: updateError } = await supabase
      .from("scheduled_posts")
      .update({
        content: nextContent,
        metadata: nextMetadata,
      })
      .eq("id", post.id)
      .select("id, content, platform, tone, status, scheduled_at, metadata")
      .single();

    if (updateError || !updated) {
      throw new Error(updateError?.message || "Failed to update scheduled post");
    }

    return NextResponse.json({ post: updated });
  } catch (error) {
    console.error("[schedule-refine] error", {
      scheduledPostId,
      mode,
      error,
    });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Refine failed" },
      { status: 500 }
    );
  }
}
