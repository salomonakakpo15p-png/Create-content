import { NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { runPipeline } from "@/lib/agents/orchestrator";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { brandId, niche, language, additionalInstructions, count = 1 } = body;

  if (!brandId) {
    return NextResponse.json({ error: "brandId is required" }, { status: 400 });
  }

  const { data: brand, error: brandError } = await supabase
    .from("brands")
    .select("*")
    .eq("id", brandId)
    .single();

  if (brandError || !brand) {
    return NextResponse.json({ error: "Brand not found" }, { status: 404 });
  }

  try {
    const pipelineResult = await runPipeline(
      {
        brandName: brand.name,
        brandDescription: brand.description || "",
        tone: brand.tone || "Professional",
        niche: niche || (brand.niches as string[])?.[0] || "General",
        audience: brand.audience || "General audience",
        platforms: (brand.platforms as string[]) || ["LinkedIn"],
        language: language || "en",
        additionalInstructions,
        userId: user.id,
      },
      count
    );

    // Save posts to database
    const posts = [];
    for (const content of pipelineResult.posts) {
      const { data: post, error: postError } = await supabase
        .from("posts")
        .insert({
          brand_id: brandId,
          niche: pipelineResult.strategy.niche,
          content,
          status: "draft",
          metadata: {
            model: pipelineResult.content.metadata.model,
            language: language || "en",
            pipeline: {
              strategy: pipelineResult.strategy,
              research: pipelineResult.research,
              visual: pipelineResult.visual,
              quality: pipelineResult.quality,
            },
            generated_at: new Date().toISOString(),
          },
        })
        .select()
        .single();

      if (!postError && post) {
        posts.push(post);
      }
    }

    return NextResponse.json({
      posts,
      pipeline: {
        strategy: pipelineResult.strategy,
        research: pipelineResult.research,
        visual: pipelineResult.visual,
        quality: pipelineResult.quality,
      },
    });
  } catch (error) {
    console.error("[API] Pipeline error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Pipeline failed" },
      { status: 500 }
    );
  }
}
