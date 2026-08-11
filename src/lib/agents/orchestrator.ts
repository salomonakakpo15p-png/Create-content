import type { AgentContext, AgentContextInput, PipelineResult } from "./types";
import { strategyAgent } from "./strategy";
import { researchAgent } from "./research";
import { contentAgent } from "./content";
import { visualAgent } from "./visual";
import { qualityAgent } from "./quality";
import { createLLMClient } from "@/llm/client";
import type { LLMProvider } from "@/llm/provider.interface";

export async function runPipeline(
  ctxInput: AgentContextInput & { llm?: LLMProvider },
  count: number = 1
): Promise<PipelineResult> {
  const llm = ctxInput.llm || (await createLLMClient());
  const ctx: AgentContext = {
    ...ctxInput,
    llm,
  };

  console.log("[Pipeline] Starting multi-agent pipeline...");

  // Step 1: Strategy Agent
  console.log("[Pipeline] Step 1: Strategy Agent analyzing brand...");
  const strategy = await strategyAgent(ctx);
  console.log(`[Pipeline] Strategy: ${strategy.niche} | ${strategy.contentType} | ${strategy.angle}`);

  // Step 2: Research Agent
  console.log("[Pipeline] Step 2: Research Agent finding trends...");
  const research = await researchAgent(ctx, strategy);
  console.log(`[Pipeline] Research: ${research.trends.length} trends, ${research.hashtags.length} hashtags`);

  // Step 3: Content Generation Agent
  console.log("[Pipeline] Step 3: Content Agent generating posts...");
  const content = await contentAgent(ctx, strategy, research, count);
  console.log(`[Pipeline] Content: ${content.posts.length} posts generated`);

  // Step 4: Visual Agent
  console.log("[Pipeline] Step 4: Visual Agent creating image prompts...");
  const visual = await visualAgent(ctx, content);
  console.log(`[Pipeline] Visual: ${visual.imagePrompts.length} image prompts created`);

  // Step 5: Quality Control Agent
  console.log("[Pipeline] Step 5: Quality Agent reviewing content...");
  const quality = await qualityAgent(ctx, content);
  console.log(`[Pipeline] Quality: approved=${quality.approved} | scores: ${JSON.stringify(quality.scores)}`);

  // Use revised posts if quality agent made changes
  const finalPosts = quality.revisedPosts && quality.revisedPosts.length > 0
    ? quality.revisedPosts
    : content.posts;

  console.log("[Pipeline] Pipeline complete!");

  return {
    strategy,
    research,
    content: {
      posts: finalPosts,
      metadata: content.metadata,
    },
    visual,
    quality,
    posts: finalPosts,
  };
}
