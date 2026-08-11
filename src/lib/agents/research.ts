import { parseJSON } from "./base";
import { createClient } from "@supabase/supabase-js";
import type { AgentContext, StrategyResult, ResearchResult } from "./types";

const REQUEST_TIMEOUT_MS = 12_000;
const MAX_SOURCES = 10;
const MAX_FEED_ITEMS = 5;
const MAX_SOURCE_SUMMARY_CHARS = 1200;

const SYSTEM_PROMPT = `You are a Research Agent. Your job is to research trends and topics for content creation based on provided sources.

CRITICAL — do not fabricate:
- "newsHighlights" may ONLY contain items taken from the provided sources.
  If no sources are provided, return an EMPTY array [] — never invent news,
  releases, versions, events or announcements.
- "trends" and "suggestedTopics" must be evergreen themes of the niche
  (practices, questions, problems, techniques), never dated news claims.

You MUST respond with ONLY a valid JSON object, no other text:
{
  "trends": ["trend1", "trend2", "trend3"],
  "hashtags": ["#hashtag1", "#hashtag2", "#hashtag3", "#hashtag4"],
  "competitorInsights": ["insight1", "insight2"],
  "suggestedTopics": ["topic1", "topic2", "topic3"],
  "newsHighlights": [],
  "contentIdeas": ["idea1", "idea2", "idea3"]
}`;

function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength).trim()}...`;
}

function decodeHtmlEntities(value: string): string {
  const namedEntities: Record<string, string> = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: "\"",
    apos: "'",
    nbsp: " ",
  };

  return value
    .replace(/&#(\d+);/g, (match, decimal) => {
      const code = parseInt(decimal, 10);
      if (!Number.isFinite(code)) return match;
      try {
        return String.fromCodePoint(code);
      } catch {
        return match;
      }
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (match, hex) => {
      const code = parseInt(hex, 16);
      if (!Number.isFinite(code)) return match;
      try {
        return String.fromCodePoint(code);
      } catch {
        return match;
      }
    })
    .replace(/&([a-zA-Z]+);/g, (match, entityName) => namedEntities[entityName] || match);
}

function stripHtml(html: string): string {
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<\/?(article|section|main|header|footer|nav|aside|div|p|li|h[1-6]|tr|td|th|ul|ol|br)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  return decodeHtmlEntities(text).replace(/\s+/g, " ").trim();
}

function getAttributeValue(tag: string, attribute: string): string | null {
  const doubleQuoted = tag.match(new RegExp(`${attribute}\\s*=\\s*"([^"]*)"`, "i"));
  if (doubleQuoted) return doubleQuoted[1];

  const singleQuoted = tag.match(new RegExp(`${attribute}\\s*=\\s*'([^']*)'`, "i"));
  if (singleQuoted) return singleQuoted[1];

  const unquoted = tag.match(new RegExp(`${attribute}\\s*=\\s*([^\\s>]+)`, "i"));
  if (unquoted) return unquoted[1];

  return null;
}

function extractTitle(html: string): string {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match ? stripHtml(match[1]) : "";
}

function extractMetaDescription(html: string): string {
  const metaTags = html.match(/<meta\s+[^>]*>/gi) || [];

  for (const tag of metaTags) {
    const name = (getAttributeValue(tag, "name") || getAttributeValue(tag, "property") || "").toLowerCase();
    if (name === "description" || name === "og:description" || name === "twitter:description") {
      const content = getAttributeValue(tag, "content");
      if (content) return stripHtml(content);
    }
  }

  return "";
}

function extractMainHtmlSegment(html: string): string {
  const articleMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
  if (articleMatch) return articleMatch[1];

  const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
  if (mainMatch) return mainMatch[1];

  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (bodyMatch) return bodyMatch[1];

  return html;
}

function looksLikeFeed(payload: string, contentType: string): boolean {
  if (/(application|text)\/(rss\+xml|atom\+xml|xml)/i.test(contentType)) return true;
  return /<rss[\s>]|<feed[\s>]|<rdf:RDF[\s>]/i.test(payload);
}

function extractTagValue(block: string, tagName: string): string {
  const safeTagName = tagName.replace(":", "\\:");
  const match = block.match(new RegExp(`<${safeTagName}[^>]*>([\\s\\S]*?)<\\/${safeTagName}>`, "i"));
  if (!match) return "";

  const withoutCdata = match[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  return stripHtml(withoutCdata);
}

function extractFeedEntries(xml: string): string[] {
  const rssItems = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
  const atomEntries = xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || [];
  const blocks = (rssItems.length > 0 ? rssItems : atomEntries).slice(0, MAX_FEED_ITEMS);

  return blocks
    .map((block) => {
      const title = extractTagValue(block, "title") || "Untitled";
      const summary =
        extractTagValue(block, "description") ||
        extractTagValue(block, "summary") ||
        extractTagValue(block, "content:encoded") ||
        extractTagValue(block, "content");

      const line = summary ? `${title}: ${summary}` : title;
      return truncate(line, 260);
    })
    .filter(Boolean);
}

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "user-agent":
          "Mozilla/5.0 (compatible; ContentFactoryBot/1.0; +https://content-factory.local)",
        accept:
          "text/html,application/xhtml+xml,application/xml,text/xml,application/rss+xml,application/atom+xml;q=0.9,*/*;q=0.8",
      },
    });
  } finally {
    clearTimeout(timeout);
  }
}

function buildPageSummary(html: string): string {
  const title = extractTitle(html);
  const description = extractMetaDescription(html);
  const mainText = truncate(stripHtml(extractMainHtmlSegment(html)), MAX_SOURCE_SUMMARY_CHARS);

  const sections = [
    title ? `Title: ${title}` : "",
    description ? `Description: ${description}` : "",
    mainText ? `Excerpt: ${mainText}` : "",
  ].filter(Boolean);

  return sections.join(" | ");
}

async function fetchSourceContent(url: string, type: string): Promise<string> {
  const normalizedUrl = url.trim();
  if (!/^https?:\/\//i.test(normalizedUrl)) {
    return `Source URL is not crawlable: ${url}`;
  }

  try {
    const response = await fetchWithTimeout(normalizedUrl, REQUEST_TIMEOUT_MS);
    if (!response.ok) {
      return `Source fetch failed (${response.status}) for ${normalizedUrl}`;
    }

    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    if (
      contentType &&
      !contentType.includes("text/") &&
      !contentType.includes("xml") &&
      !contentType.includes("html")
    ) {
      return `Source content type is not text (${contentType}) for ${normalizedUrl}`;
    }

    const payload = await response.text();

    if (type === "rss" || type === "blog" || looksLikeFeed(payload, contentType)) {
      const entries = extractFeedEntries(payload);
      if (entries.length > 0) {
        return `Feed entries: ${entries.join(" | ")}`;
      }
    }

    const pageSummary = buildPageSummary(payload);
    if (pageSummary) {
      return pageSummary;
    }

    return `Source: ${normalizedUrl} (Type: ${type}, no extractable text)`;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown crawl error";
    return `Source: ${normalizedUrl} (crawl failed: ${message})`;
  }
}

async function getUserSources(userId: string): Promise<{ name: string; url: string; type: string; category: string }[]> {
  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
    );

    const { data } = await supabase
      .from("sources")
      .select("name, url, type, category")
      .eq("user_id", userId)
      .eq("is_active", true);

    return data || [];
  } catch {
    return [];
  }
}

export async function researchAgent(
  ctx: AgentContext & { userId?: string },
  strategy: StrategyResult
): Promise<ResearchResult> {
  // Fetch user's configured sources
  const sources = ctx.userId ? await getUserSources(ctx.userId) : [];

  // Fetch content from sources
  const sourceContents = await Promise.all(
    sources.slice(0, MAX_SOURCES).map(async (source) => {
      const content = await fetchSourceContent(source.url, source.type);
      return `[${source.name} (${source.category})]: ${content}`;
    })
  );

  const sourcesText = sourceContents.length > 0
    ? `\n\nUser's configured sources:\n${sourceContents.join("\n\n")}`
    : "\n\nNo sources provided: newsHighlights MUST be an empty array.";

  const categoryContext = sources.length > 0
    ? `\nSource categories: ${[...new Set(sources.map(s => s.category))].join(", ")}`
    : "";

  const prompt = `Research content opportunities for this brand:

Brand: ${ctx.brandName}
Niche: ${strategy.niche}
Content Type: ${strategy.contentType}
Angle: ${strategy.angle}
Target Audience: ${ctx.audience || "General"}
Language: ${ctx.language}
${categoryContext}
${sourcesText}

Instructions:
1. Identify evergreen themes and recurring questions in ${strategy.niche}
2. Find hashtags relevant to the niche
3. Suggest 5-10 content topics (practices, problems, techniques, retours d'expérience)
4. newsHighlights: ONLY items explicitly present in the sources above — empty array otherwise
5. Generate 5-10 content ideas that combine those themes with the brand's angle

Focus on content that would genuinely engage the target audience: practical
value, lessons learned, opinions, how-to — never invented announcements.`;

  const response = await ctx.llm.generate({
    prompt,
    systemPrompt: SYSTEM_PROMPT,
    taskType: "research",
  });
  return parseJSON<ResearchResult>(response.text);
}
