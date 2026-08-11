import type { LLMProvider } from "@/llm/provider.interface";
import type { PostLengthPreset } from "@/lib/publishing/platform-limits";

export interface AgentContextInput {
  brandName: string;
  brandDescription: string;
  tone: string;
  niche: string;
  audience: string;
  platforms: string[];
  language: string;
  additionalInstructions?: string;
  userId?: string;
  /** Préréglage de longueur des posts (défaut : medium). */
  postLength?: PostLengthPreset;
}

export interface AgentContext extends AgentContextInput {
  llm: LLMProvider;
}

export interface StrategyResult {
  niche: string;
  contentType: string;
  angle: string;
  keywords: string[];
  tone: string;
}

export interface ResearchResult {
  trends: string[];
  hashtags: string[];
  competitorInsights: string[];
  suggestedTopics: string[];
  newsHighlights?: string[];
  contentIdeas?: string[];
}

export interface ContentResult {
  posts: string[];
  metadata: {
    model: string;
    tokens: number;
  };
}

export interface VisualResult {
  imagePrompts: string[];
  altTexts: string[];
}

export interface QualityResult {
  approved: boolean;
  scores: {
    coherence: number;
    tone: number;
    engagement: number;
    compliance: number;
  };
  feedback: string;
  revisedPosts?: string[];
}

export interface PublishResult {
  published: boolean;
  platforms: {
    name: string;
    success: boolean;
    messageId?: string;
    error?: string;
  }[];
}

export interface PipelineResult {
  strategy: StrategyResult;
  research: ResearchResult;
  content: ContentResult;
  visual: VisualResult;
  quality: QualityResult;
  posts: string[];
}
