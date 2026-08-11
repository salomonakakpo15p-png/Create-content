"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ArrowLeft, CheckCircle2, Loader2, ThumbsUp } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/dashboard-layout";
import { useI18n } from "@/i18n/provider";

interface FacebookPageOption {
  id: string;
  name: string;
  category: string | null;
  fan_count: number;
  connected: boolean;
}

interface FacebookPickerProps {
  brandId: string;
  brandName: string;
  hasSession: boolean;
}

export function FacebookPicker({ brandId, brandName, hasSession }: FacebookPickerProps) {
  const router = useRouter();
  const supabase = createClient();
  const { t } = useI18n();

  const [user, setUser] = useState<{ email?: string | null } | null>(null);
  const [pages, setPages] = useState<FacebookPageOption[] | null>(null);
  const [loadingPages, setLoadingPages] = useState(hasSession);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const getUser = async () => {
      const { data } = await supabase.auth.getUser();
      setUser(data.user);
    };
    getUser();
  }, [supabase]);

  useEffect(() => {
    if (!hasSession) return;
    const loadPages = async () => {
      setLoadingPages(true);
      try {
        const response = await fetch("/api/channels/facebook/pages");
        const payload = (await response.json().catch(() => ({}))) as {
          pages?: FacebookPageOption[];
          error?: string;
        };
        if (!response.ok || !payload.pages) {
          setError(payload.error || "Failed to load pages.");
          return;
        }
        setPages(payload.pages);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load pages.");
      } finally {
        setLoadingPages(false);
      }
    };
    loadPages();
  }, [hasSession]);

  const handleSave = async (pageId: string) => {
    setSavingId(pageId);
    try {
      const response = await fetch("/api/channels/facebook/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pageId }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        page?: { name?: string };
      };
      if (!response.ok || !payload.success) {
        setSavingId(null);
        toast.error(payload.error || "Failed to connect page.");
        return;
      }
      setSavingId(null);
      toast.success(`Page "${payload.page?.name || pageId}" connected.`);
      router.push(`/brand/${brandId}/channels`);
      router.refresh();
    } catch (e) {
      setSavingId(null);
      toast.error(e instanceof Error ? e.message : "Failed to connect page.");
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <DashboardLayout user={user || { email: "" }} onSignOut={handleSignOut}>
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href={`/brand/${brandId}/channels`}>
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold">Connect a Facebook Page</h1>
            <p className="text-muted-foreground">
              {t("channels.subtitle", { brandName })}
            </p>
          </div>
        </div>

        <Alert>
          <ThumbsUp className="h-4 w-4" />
          <AlertTitle>Choose a Page to publish on</AlertTitle>
          <AlertDescription className="text-sm">
            Select the Facebook Page where approved posts will be published. You can connect
            several pages, each as its own channel.
          </AlertDescription>
        </Alert>

        {!hasSession && (
          <Alert variant="destructive">
            <AlertTitle>Session expired</AlertTitle>
            <AlertDescription className="text-sm">
              The Facebook OAuth session is missing. Please go back to the channels page and
              click &quot;Connect Facebook&quot; again.
            </AlertDescription>
          </Alert>
        )}

        {loadingPages && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <span className="ml-2 text-sm text-muted-foreground">Loading your Facebook pages...</span>
          </div>
        )}

        {error && !loadingPages && (
          <Alert variant="destructive">
            <AlertTitle>Error</AlertTitle>
            <AlertDescription className="text-sm">{error}</AlertDescription>
          </Alert>
        )}

        {pages && !loadingPages && (
          <div className="space-y-3">
            {pages.length === 0 && (
              <Card>
                <CardContent className="py-8 text-center text-sm text-muted-foreground">
                  No Facebook Pages found for this account. Make sure you are an admin of a
                  Page linked to this Facebook account.
                </CardContent>
              </Card>
            )}
            {pages.map((page) => (
              <Card key={page.id}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <div>
                    <CardTitle className="text-base">{page.name}</CardTitle>
                    <CardDescription className="text-sm">
                      {page.category || "Facebook Page"}
                      {page.fan_count > 0 && ` · ${page.fan_count.toLocaleString()} followers`}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    {page.connected && (
                      <span className="inline-flex items-center gap-1 text-sm text-green-600">
                        <CheckCircle2 className="h-4 w-4" /> Connected
                      </span>
                    )}
                    <Button
                      type="button"
                      onClick={() => handleSave(page.id)}
                      disabled={page.connected || savingId === page.id}
                    >
                      {savingId === page.id ? "Connecting..." : page.connected ? "Connected" : "Connect"}
                    </Button>
                  </div>
                </CardHeader>
              </Card>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
