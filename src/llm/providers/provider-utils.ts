export function normalizeBaseUrl(rawBaseUrl: string): string {
  return rawBaseUrl.trim().replace(/\/+$/, "");
}

export function normalizeImoleBaseUrl(rawBaseUrl: string): string {
  const normalized = normalizeBaseUrl(rawBaseUrl);
  if (normalized.includes("imole.app") && !/\/v\d+$/.test(normalized)) {
    return `${normalized}/v1`;
  }
  return normalized;
}

export function combinePrompts(prompt: string, systemPrompt?: string): string {
  if (!systemPrompt?.trim()) return prompt;
  return `${systemPrompt}\n\n${prompt}`;
}

export async function extractErrorMessage(response: Response): Promise<string> {
  const raw = await response.text().catch(() => "");
  if (!raw) return `HTTP ${response.status}`;

  try {
    const parsed = JSON.parse(raw) as {
      error?: { message?: string } | string;
      message?: string;
      detail?: string;
      title?: string;
    };

    if (typeof parsed.error === "string") return parsed.error;
    if (typeof parsed.error?.message === "string") return parsed.error.message;
    if (typeof parsed.message === "string") return parsed.message;
    if (typeof parsed.detail === "string") return parsed.detail;
    if (typeof parsed.title === "string") return parsed.title;
  } catch {
    // fallback to raw body
  }

  return `${response.status}: ${raw}`;
}

export function extractResponsesText(data: unknown): string {
  const payload = data as {
    output_text?: string;
    output?: Array<{
      content?: Array<{ type?: string; text?: string }>;
    }>;
  };

  if (typeof payload.output_text === "string" && payload.output_text.trim()) {
    return payload.output_text.trim();
  }

  const flattened = (payload.output || [])
    .flatMap((item) => item.content || [])
    .filter((content) => content?.type === "output_text" && typeof content.text === "string")
    .map((content) => content.text as string)
    .join("\n")
    .trim();

  if (flattened) return flattened;
  return payload.output?.[0]?.content?.[0]?.text?.trim() || "";
}

export function extractChatCompletionsText(data: unknown): string {
  const payload = data as {
    choices?: Array<{
      message?: { content?: string | Array<{ type?: string; text?: string }> };
    }>;
  };

  const content = payload.choices?.[0]?.message?.content;

  if (typeof content === "string") return content.trim();

  if (Array.isArray(content)) {
    return content
      .map((item) => (typeof item?.text === "string" ? item.text : ""))
      .join("\n")
      .trim();
  }

  return "";
}

export function extractUsageTokens(data: unknown): number {
  const payload = data as {
    usage?: {
      total_tokens?: number;
      totalTokenCount?: number;
    };
    usageMetadata?: {
      totalTokenCount?: number;
    };
  };

  return (
    payload.usage?.total_tokens ||
    payload.usage?.totalTokenCount ||
    payload.usageMetadata?.totalTokenCount ||
    0
  );
}
