import type { AgentContext, StrategyResult, ResearchResult, ContentResult } from "./types";
import {
  getTargetRange,
  normalizePostLength,
} from "@/lib/publishing/platform-limits";

const SYSTEM_PROMPT = `You are a Content Generation Agent. You create engaging social media content.

Rules:
- Write in the specified language
- Use the specified tone
- Include relevant hashtags from the research
- Make it authentic and human
- Do NOT use generic AI phrases
- Each post must be unique and engaging

FACTUAL GROUNDING (critical):
- NEVER invent facts: no product launches, releases, versions, events,
  partnerships, statistics, client names or personal news that are not
  explicitly stated in the brief. The brand has NOT announced anything
  unless the brief says so.
- Do NOT write announcement-style posts ("we are thrilled to announce...")
  unless the brief explicitly contains that announcement.
- Base the post ONLY on: the brand profile, the theme/angle/objective
  provided, and general timeless knowledge of the niche.
- When you lack specifics, write value content instead: practical tips,
  lessons learned, opinions, how-to advice, or a question to the audience.

LENGTH & STRUCTURE:
- Respect the target character range given in the brief.
- Structure: strong hook on the first line, 2-4 short paragraphs or a
  short list, then a call-to-action, then 3-5 hashtags.
- Never deliver a single-paragraph stub.`;

function normalizeForCompare(value: string): string {
  return value
    .toLowerCase()
    .replace(/[#@]/g, " ")
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function pickCyclic(values: string[] | undefined, index: number, fallback: string): string {
  if (!values || values.length === 0) return fallback;
  return values[index % values.length] || fallback;
}

export async function contentAgent(
  ctx: AgentContext,
  strategy: StrategyResult,
  research: ResearchResult,
  count: number = 1
): Promise<ContentResult> {
  const posts: string[] = [];
  let totalTokens = 0;
  let lastModel = "unknown";

  // Le contenu de base est ensuite reformaté par plateforme : on vise la
  // fourchette de la plateforme la plus permissive (X seul = cas thread).
  const lengthPreset = normalizePostLength(ctx.postLength);
  const basePlatform =
    ctx.platforms.find((p) => p.trim().toLowerCase() !== "x" && p.trim().toLowerCase() !== "twitter") ||
    ctx.platforms[0] ||
    "linkedin";
  const targetRange = getTargetRange(basePlatform, lengthPreset);

  for (let i = 0; i < count; i++) {
    const selectedTopic = pickCyclic(research.suggestedTopics, i, strategy.niche);
    const selectedTrend = pickCyclic(research.trends, i, strategy.niche);
    const selectedIdea = pickCyclic(research.contentIdeas, i, selectedTopic);
    const selectedHighlight = pickCyclic(research.newsHighlights, i, selectedTrend);

    const previousPostsBlock =
      posts.length > 0
        ? posts.map((post, index) => `${index + 1}. ${post}`).join("\n")
        : "None";

    const buildPrompt = (extraConstraint: string) => `Create post ${i + 1} of ${count} for this brand:

Brand: ${ctx.brandName}
Brand description (the ONLY factual source about this brand): ${ctx.brandDescription || "Not provided — do not invent any brand facts."}
Niche: ${strategy.niche}
Angle: ${strategy.angle}
Content Type: ${strategy.contentType}
Tone: ${strategy.tone}
Audience: ${ctx.audience || "General"}
Language: ${ctx.language}
Platforms: ${ctx.platforms.join(", ")}
Target length: between ${targetRange.min} and ${targetRange.max} characters (${lengthPreset}).

Trends to incorporate: ${research.trends.join(", ")}
Hashtags to use: ${research.hashtags.join(", ")}
Topics: ${research.suggestedTopics.join(", ")}
Primary topic for this post: ${selectedTopic}
Primary trend for this post: ${selectedTrend}
Primary idea for this post: ${selectedIdea}
Relevant highlight (inspiration only — do NOT present as news or as something the brand did): ${selectedHighlight}

${ctx.additionalInstructions ? `Additional: ${ctx.additionalInstructions}` : ""}
${extraConstraint ? `Extra constraint: ${extraConstraint}` : ""}

Previous generated posts (must stay clearly different):
${previousPostsBlock}

Write ONE engaging social media post. Include 3-5 relevant hashtags at the end.`;

    const firstTry = await ctx.llm.generate({
      prompt: buildPrompt(""),
      systemPrompt: SYSTEM_PROMPT,
      taskType: "content",
    });

    let nextPost = firstTry.text.trim();
    let nextTokens = firstTry.tokens;
    let nextModel = `${firstTry.provider}:${firstTry.model}`;

    const nextKey = normalizeForCompare(nextPost);
    const isDuplicate = posts.some((existing) => normalizeForCompare(existing) === nextKey);

    if (isDuplicate) {
      const retry = await ctx.llm.generate({
        prompt: buildPrompt(
          "The previous draft was too similar to existing posts. Use a new hook, new structure, and a different angle."
        ),
        systemPrompt: SYSTEM_PROMPT,
        taskType: "content",
      });

      const retryText = retry.text.trim();
      if (retryText) {
        nextPost = retryText;
        nextModel = `${retry.provider}:${retry.model}`;
      }
      nextTokens += retry.tokens;
    }

    posts.push(nextPost);
    totalTokens += nextTokens;
    lastModel = nextModel;
  }

  return {
    posts,
    metadata: {
      model: lastModel,
      tokens: totalTokens,
    },
  };
}
