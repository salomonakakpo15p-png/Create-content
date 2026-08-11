"use client";

import { useState, useEffect } from "react";
import { ChannelConnector } from "@/components/channel-connector";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/utils/supabase/client";
import { useRouter } from "next/navigation";
import { DashboardLayout } from "@/components/dashboard-layout";
import { useI18n } from "@/i18n/provider";

interface Channel {
  id: string;
  type: string;
  name: string | null;
  channel_id: string | null;
  token: string | null;
  access_token: string | null;
  refresh_token: string | null;
  expires_at: string | null;
  is_active: boolean | null;
  config: Record<string, unknown> | null;
  created_at: string;
}

export default function ChannelsClientPage({
  brandId,
  brandName,
  initialChannels,
}: {
  brandId: string;
  brandName: string;
  initialChannels: Channel[];
}) {
  const router = useRouter();
  const supabase = createClient();
  const { t } = useI18n();
  const [user, setUser] = useState<{ email?: string | null } | null>(null);
  const [channels, setChannels] = useState<Channel[]>(initialChannels);

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      setUser(user);
    };
    getUser();
  }, [supabase]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  return (
    <DashboardLayout user={user || { email: "" }} onSignOut={handleSignOut}>
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href={`/brand/${brandId}`}>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold">{t("channels.title")}</h1>
            <p className="text-muted-foreground">
              {t("channels.subtitle", { brandName })}
            </p>
          </div>
        </div>

        <ChannelConnector
          brandId={brandId}
          channels={channels}
          onChannelsChange={setChannels}
        />
      </div>
    </DashboardLayout>
  );
}
