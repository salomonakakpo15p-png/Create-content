import { parseJSON } from "./base";
import type { AgentContext, ContentResult, QualityResult } from "./types";

const SYSTEM_PROMPT = `You are a Quality Control Agent. Your job is to review content and ensure it meets quality standards.

You MUST respond with ONLY a valid JSON object, no other text:
{
  "approved": true/false,
  "scores": {
    "coherence": 0-100,
    "tone": 0-100,
    "engagement": 0-100,
    "compliance": 0-100
  },
  "feedback": "detailed feedback on the content",
  "revisedPosts": ["revised post 1"] // only if changes needed
}`;

export async function qualityAgent(
  ctx: AgentContext,
  content: ContentResult
): Promise<QualityResult> {
  const postsText = content.posts
    .map((p, i) => `Post ${i + 1}:\n${p}`)
    .join("\n\n---\n\n");

  const prompt = `Review these social media posts for quality:

Brand: ${ctx.brandName}
Target Audience: ${ctx.audience || "General"}
Tone: ${ctx.tone || "Professional"}
Platforms: ${ctx.platforms.join(", ")}
Language: ${ctx.language}

Posts to review:
${postsText}

Evaluate each post for:
1. Coherence - Is the message clear and logical?
2. Tone - Does it match the brand voice?
3. Engagement - Will it attract the target audience?
4. Compliance - Are there any issues (spam, inappropriate content, etc)?

If any post scores below 70 on any metric, provide a revised version.`;

  const response = await ctx.llm.generate({
    prompt,
    systemPrompt: SYSTEM_PROMPT,
    taskType: "review",
  });
  return parseJSON<QualityResult>(response.text);
}
