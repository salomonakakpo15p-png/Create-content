import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { notFound } from "next/navigation";
import { FacebookPicker } from "./facebook-picker";

export default async function FacebookConnectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: brand } = await supabase
    .from("brands")
    .select("id, name")
    .eq("id", id)
    .eq("user_id", user?.id || "")
    .single();

  if (!brand) {
    notFound();
  }

  const hasSession = Boolean(cookieStore.get("fb_user_token")?.value);

  return (
    <FacebookPicker
      brandId={brand.id}
      brandName={brand.name}
      hasSession={hasSession}
    />
  );
}
