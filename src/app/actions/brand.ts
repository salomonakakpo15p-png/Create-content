"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";

type BrandFormData = {
  name: string;
  type: string;
  description: string;
  tone?: string;
  tones?: string[];
  niches: string[];
  audience: string;
  platforms: string[];
  social_links?: { platform: string; url: string }[];
  logo_url?: string | null;
};

type BrandPayload = {
  name: string;
  type: string;
  description: string | null;
  tone: string | null;
  niches: string[];
  audience: string | null;
  platforms: string[];
  tones?: string[];
  social_links?: { platform: string; url: string }[];
  logo_url?: string | null;
};

function normalizeTones(formData: BrandFormData): string[] {
  const normalizedTones = (formData.tones || [])
    .map((tone) => tone.trim())
    .filter(Boolean);

  if (normalizedTones.length === 0 && formData.tone?.trim()) {
    normalizedTones.push(formData.tone.trim());
  }

  return normalizedTones;
}

function buildBrandPayload(
  formData: BrandFormData,
  normalizedTones: string[],
  includeTones: boolean,
  includeSocialLinks: boolean,
  includeLogoUrl: boolean
): BrandPayload {
  const payload: BrandPayload = {
    name: formData.name,
    type: formData.type,
    description: formData.description || null,
    tone: normalizedTones[0] || null,
    niches: formData.niches,
    audience: formData.audience || null,
    platforms: formData.platforms,
  };

  if (includeTones) {
    payload.tones = normalizedTones;
  }

  if (includeSocialLinks) {
    payload.social_links = formData.social_links || [];
  }

  if (includeLogoUrl) {
    payload.logo_url = formData.logo_url || null;
  }

  return payload;
}

function isMissingBrandColumn(
  errorMessage: string | undefined,
  column: "tones" | "social_links" | "logo_url"
): boolean {
  if (!errorMessage) return false;
  return errorMessage.includes(`Could not find the '${column}' column of 'brands'`);
}

export async function createBrand(formData: BrandFormData) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Not authenticated");
  }

  const normalizedTones = normalizeTones(formData);
  let includeTones = true;
  let includeSocialLinks = true;
  let includeLogoUrl = true;
  let data: { id: string } | null = null;

  for (let attempt = 0; attempt < 4; attempt++) {
    const payload = buildBrandPayload(
      formData,
      normalizedTones,
      includeTones,
      includeSocialLinks,
      includeLogoUrl
    );

    const result = await supabase
      .from("brands")
      .insert({
        user_id: user.id,
        ...payload,
      })
      .select("id")
      .single();

    if (!result.error) {
      data = result.data;
      break;
    }

    console.error("[createBrand] insert failed", {
      attempt: attempt + 1,
      message: result.error.message,
      includeTones,
      includeSocialLinks,
      includeLogoUrl,
    });

    if (includeTones && isMissingBrandColumn(result.error.message, "tones")) {
      includeTones = false;
      continue;
    }

    if (
      includeSocialLinks &&
      isMissingBrandColumn(result.error.message, "social_links")
    ) {
      includeSocialLinks = false;
      continue;
    }

    if (includeLogoUrl && isMissingBrandColumn(result.error.message, "logo_url")) {
      includeLogoUrl = false;
      continue;
    }

    throw new Error(result.error.message);
  }

  if (!data) {
    throw new Error(
      "Brands schema is outdated. Please run migrations for tones, social_links and logo_url columns."
    );
  }

  revalidatePath("/dashboard");
  redirect(`/brand/${data.id}`);
}

export async function updateBrand(
  brandId: string,
  formData: BrandFormData
) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error("Not authenticated");
  }

  const normalizedTones = normalizeTones(formData);
  let includeTones = true;
  let includeSocialLinks = true;
  let includeLogoUrl = true;
  let data: { id: string }[] | null = null;

  for (let attempt = 0; attempt < 4; attempt++) {
    const payload = buildBrandPayload(
      formData,
      normalizedTones,
      includeTones,
      includeSocialLinks,
      includeLogoUrl
    );

    const result = await supabase
      .from("brands")
      .update(payload)
      .eq("id", brandId)
      .eq("user_id", user.id)
      .select("id");

    if (!result.error) {
      data = result.data;
      break;
    }

    console.error("[updateBrand] update failed", {
      brandId,
      attempt: attempt + 1,
      message: result.error.message,
      includeTones,
      includeSocialLinks,
      includeLogoUrl,
    });

    if (includeTones && isMissingBrandColumn(result.error.message, "tones")) {
      includeTones = false;
      continue;
    }

    if (
      includeSocialLinks &&
      isMissingBrandColumn(result.error.message, "social_links")
    ) {
      includeSocialLinks = false;
      continue;
    }

    if (includeLogoUrl && isMissingBrandColumn(result.error.message, "logo_url")) {
      includeLogoUrl = false;
      continue;
    }

    throw new Error(result.error.message);
  }

  if (!data) {
    throw new Error(
      "Brands schema is outdated. Please run migrations for tones, social_links and logo_url columns."
    );
  }

  if (!data || data.length === 0) {
    throw new Error("Brand not found or access denied");
  }

  revalidatePath("/dashboard");
  revalidatePath(`/brand/${brandId}`);
}

export async function deleteBrand(brandId: string) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const { error } = await supabase.from("brands").delete().eq("id", brandId);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/dashboard");
  redirect("/dashboard");
}
