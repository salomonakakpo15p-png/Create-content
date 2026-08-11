import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { LinkedInPicker } from "./linkedin-picker";

export default async function LinkedInChannelPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const { data: brand } = await supabase
    .from("brands")
    .select("id, name")
    .eq("id", id)
    .single();

  if (!brand) {
    notFound();
  }

  const hasSession = Boolean(cookieStore.get("li_access_token")?.value);

  return (
    <LinkedInPicker brandId={id} brandName={brand.name} hasSession={hasSession} />
  );
}
