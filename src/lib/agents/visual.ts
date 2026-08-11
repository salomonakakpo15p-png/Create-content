import { parseJSON } from "./base";
import type { AgentContext, ContentResult, VisualResult } from "./types";

const SYSTEM_PROMPT = `You are a Visual Generation Agent. Your job is to create image prompts for social media posts.

You MUST respond with ONLY a valid JSON object, no other text:
{
  "imagePrompts": ["detailed prompt for image 1", "detailed prompt for image 2"],
  "altTexts": ["alt text for image 1", "alt text for image 2"]
}`;

export async function visualAgent(
  ctx: AgentContext,
  content: ContentResult
): Promise<VisualResult> {
  const postsText = content.posts
    .map((p, i) => `Post ${i + 1}: ${p.substring(0, 200)}...`)
    .join("\n\n");

  const prompt = `Create image prompts for these social media posts:

Brand: ${ctx.brandName}
Brand Description: ${ctx.brandDescription || "N/A"}
Language: ${ctx.language}

Posts:
${postsText}

For each post, create a detailed image generation prompt that would create an engaging visual to accompany the post. Also provide descriptive alt text for accessibility.`;

  const response = await ctx.llm.generate({
    prompt,
    systemPrompt: SYSTEM_PROMPT,
    taskType: "content",
  });
  return parseJSON<VisualResult>(response.text);
}
