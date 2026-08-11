import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import ChannelsClientPage from "./channels-client";

export default async function ChannelsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const { data: brand } = await supabase
    .from("brands")
    .select("*")
    .eq("id", id)
    .single();

  if (!brand) {
    notFound();
  }

  const { data: channels } = await supabase
    .from("channels")
    .select("*")
    .eq("brand_id", id);

  return (
    <ChannelsClientPage
      brandId={id}
      brandName={brand.name}
      initialChannels={channels || []}
    />
  );
}
