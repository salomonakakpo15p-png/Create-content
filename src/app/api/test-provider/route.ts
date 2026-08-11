import { NextResponse } from "next/server";

function normalizeBaseUrl(rawBaseUrl: string): string {
  const baseUrl = rawBaseUrl.trim().replace(/\/+$/, "");
  if (baseUrl.includes("imole.app") && !/\/v\d+$/.test(baseUrl)) {
    return `${baseUrl}/v1`;
  }
  return baseUrl;
}

function extractResponsesText(data: unknown): string {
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

function extractChatText(data: unknown): string {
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

export async function POST(request: Request) {
  const { baseUrl, apiKey, wireApi, model } = await request.json();

  if (!baseUrl) {
    return NextResponse.json({ error: "Base URL is required" }, { status: 400 });
  }

  try {
    let response;
    const normalizedBaseUrl = normalizeBaseUrl(baseUrl);
    
    if (wireApi === "responses") {
      // Imole-style responses API
      response = await fetch(`${normalizedBaseUrl}/responses`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: model || "gpt-5.4",
          input: "Say hello in 3 words",
        }),
      });
    } else {
      // OpenAI-style chat completions
      response = await fetch(`${normalizedBaseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
        },
        body: JSON.stringify({
          model: model || "gpt-4o",
          messages: [{ role: "user", content: "Say hello in 3 words" }],
          max_tokens: 50,
        }),
      });
    }

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      return NextResponse.json({
        success: false,
        error: error.error?.message || error.error || `HTTP ${response.status}`,
      });
    }

    const data = await response.json();
    
    // Extract text based on API type
    let text = "";
    if (wireApi === "responses") {
      text = extractResponsesText(data);
    } else {
      text = extractChatText(data);
    }

    return NextResponse.json({
      success: true,
      model: model,
      text: text,
      usage: data.usage,
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : "Connection failed",
    });
  }
}
