import { generateText } from "@/llm/client";
import {
  getTargetRange,
  normalizePostLength,
  type PostLengthPreset,
} from "@/lib/publishing/platform-limits";

const PLATFORM_STYLE_GUIDE: Record<string, string> = {
  telegram:
    "Clear and concise. Keep short paragraphs, practical wording, and a direct CTA.",
  linkedin:
    "Professional and insight-driven. Use a strong hook, structured paragraphs, and business-oriented framing.",
  facebook:
    "Conversational and community-first. Friendly tone, easy readability, and engaging CTA.",
  instagram:
    "Caption style with emotional hook, short lines, and relevant hashtags at the end.",
  x:
    "Very concise. Keep under 280 characters when possible, with a punchy hook and compact CTA.",
};

function normalizePlatform(platform: string): string {
  const normalized = platform.trim().toLowerCase();
  return normalized === "twitter" ? "x" : normalized;
}

export async function reformatContentForPlatform(params: {
  baseContent: string;
  platform: string;
  language: string;
  tone: string;
  additionalInstructions?: string;
  postLength?: PostLengthPreset;
}): Promise<string> {
  const targetPlatform = normalizePlatform(params.platform);
  const styleGuide = PLATFORM_STYLE_GUIDE[targetPlatform] || "Adapt copy for the target social platform.";
  const preset = normalizePostLength(params.postLength);
  const range = getTargetRange(targetPlatform, preset);

  const lengthRules = range.isThread
    ? `- Format as an X THREAD: 2 to 6 tweets, each 270 characters MAX.
- Separate each tweet with a line containing only: ---
- Do NOT number the tweets (numbering is added automatically).
- The first tweet must hook; the last one carries the CTA and hashtags.`
    : `- Target length: between ${range.min} and ${range.max} characters.
- NEVER exceed ${range.hardLimit} characters (platform hard limit).
- Do not shorten below ${range.min} characters: preserve the substance.`;

  try {
    const response = await generateText({
      taskType: "content",
      temperature: 0.4,
      maxTokens: Math.min(2000, Math.ceil(range.max / 2) + 300),
      systemPrompt:
        "You are a social media editor. Reformat content for a target platform while preserving the same core message. Return only the final post text, no explanations.",
      prompt: `Reformat this post for ${targetPlatform}.

Language: ${params.language}
Tone: ${params.tone}
Style requirements: ${styleGuide}
${params.additionalInstructions ? `Additional instructions: ${params.additionalInstructions}` : ""}

Rules:
- Preserve the same message and intent.
- Keep factual meaning intact.
- Do not invent claims.
${lengthRules}
- Keep hashtags relevant and platform-appropriate.
- Output only the final post text.

Base post:
"""${params.baseContent}"""`,
    });

    const formatted = response.text.trim();
    return formatted || params.baseContent;
  } catch {
    return params.baseContent;
  }
}
