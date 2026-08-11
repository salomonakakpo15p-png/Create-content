import { parseJSON } from "./base";
import type { AgentContext, StrategyResult } from "./types";

const SYSTEM_PROMPT = `You are a Content Strategy Agent. Your job is to analyze a brand and determine the best content strategy.

You MUST respond with ONLY a valid JSON object, no other text:
{
  "niche": "the specific niche to focus on",
  "contentType": "post|thread|carousel|story",
  "angle": "the creative angle for the content",
  "keywords": ["keyword1", "keyword2", "keyword3"],
  "tone": "the specific tone to use"
}`;

export async function strategyAgent(
  ctx: AgentContext
): Promise<StrategyResult> {
  const prompt = `Analyze this brand and create a content strategy:

Brand: ${ctx.brandName}
Description: ${ctx.brandDescription || "N/A"}
Base Tone: ${ctx.tone || "Professional"}
Available Niches: ${ctx.niche || "General"}
Audience: ${ctx.audience || "General"}
Platforms: ${ctx.platforms.join(", ")}
${ctx.additionalInstructions ? `Instructions: ${ctx.additionalInstructions}` : ""}

Choose the BEST niche from the available options and define a content strategy.`;

  const response = await ctx.llm.generate({
    prompt,
    systemPrompt: SYSTEM_PROMPT,
    taskType: "strategy",
  });
  return parseJSON<StrategyResult>(response.text);
}
