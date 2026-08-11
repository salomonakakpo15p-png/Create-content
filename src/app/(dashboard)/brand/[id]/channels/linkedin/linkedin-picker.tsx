"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ArrowLeft, Building2, CheckCircle2, Loader2, UserRound } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/dashboard-layout";
import { useI18n } from "@/i18n/provider";

interface LinkedInTarget {
  urn: string;
  name: string;
  picture?: string | null;
}

interface LinkedInPickerProps {
  brandId: string;
  brandName: string;
  hasSession: boolean;
}

export function LinkedInPicker({ brandId, brandName, hasSession }: LinkedInPickerProps) {
  const router = useRouter();
  const supabase = createClient();
  const { t } = useI18n();

  const [user, setUser] = useState<{ email?: string | null } | null>(null);
  const [profile, setProfile] = useState<LinkedInTarget | null>(null);
  const [organizations, setOrganizations] = useState<LinkedInTarget[]>([]);
  const [loadingTargets, setLoadingTargets] = useState(hasSession);
  const [savingUrn, setSavingUrn] = useState<string | null>(null);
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
    const loadTargets = async () => {
      setLoadingTargets(true);
      try {
        const response = await fetch("/api/channels/linkedin/targets");
        const payload = (await response.json().catch(() => ({}))) as {
          profile?: LinkedInTarget;
          organizations?: LinkedInTarget[];
          error?: string;
        };
        if (!response.ok || !payload.profile) {
          setError(payload.error || "Failed to load LinkedIn targets.");
          return;
        }
        setProfile(payload.profile);
        setOrganizations(payload.organizations || []);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load LinkedIn targets.");
      } finally {
        setLoadingTargets(false);
      }
    };
    loadTargets();
  }, [hasSession]);

  const handleSave = async (target: LinkedInTarget, type: "person" | "organization") => {
    setSavingUrn(target.urn);
    try {
      const response = await fetch("/api/channels/linkedin/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target: { type, urn: target.urn, name: target.name } }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        target?: { name?: string };
      };
      if (!response.ok || !payload.success) {
        setSavingUrn(null);
        toast.error(payload.error || "Failed to connect LinkedIn.");
        return;
      }
      setSavingUrn(null);
      toast.success(`LinkedIn "${payload.target?.name || target.name}" connected.`);
      router.push(`/brand/${brandId}/channels`);
      router.refresh();
    } catch (e) {
      setSavingUrn(null);
      toast.error(e instanceof Error ? e.message : "Failed to connect LinkedIn.");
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
            <h1 className="text-2xl font-bold">Connect LinkedIn</h1>
            <p className="text-muted-foreground">
              {t("channels.subtitle", { brandName })}
            </p>
          </div>
        </div>

        <Alert>
          <UserRound className="h-4 w-4" />
          <AlertTitle>Where do you want to publish?</AlertTitle>
          <AlertDescription className="text-sm">
            Select your personal profile or one of your organization pages. Approved posts
            will be published on the chosen target as public LinkedIn posts.
          </AlertDescription>
        </Alert>

        {!hasSession && (
          <Alert variant="destructive">
            <AlertTitle>Session expired</AlertTitle>
            <AlertDescription className="text-sm">
              The LinkedIn OAuth session is missing. Please go back to the channels page and
              click &quot;Connect LinkedIn&quot; again.
            </AlertDescription>
          </Alert>
        )}

        {loadingTargets && (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <span className="ml-2 text-sm text-muted-foreground">Loading your LinkedIn targets...</span>
          </div>
        )}

        {error && !loadingTargets && (
          <Alert variant="destructive">
            <AlertTitle>Error</AlertTitle>
            <AlertDescription className="text-sm">{error}</AlertDescription>
          </Alert>
        )}

        {!loadingTargets && profile && (
          <div className="space-y-3">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0A66C2]/10 text-[#0A66C2]">
                    {profile.picture ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={profile.picture}
                        alt={profile.name}
                        className="h-10 w-10 rounded-full object-cover"
                      />
                    ) : (
                      <UserRound className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <CardTitle className="text-base">Your profile</CardTitle>
                    <CardDescription className="text-sm">{profile.name}</CardDescription>
                  </div>
                </div>
                <Button type="button" onClick={() => handleSave(profile, "person")} disabled={savingUrn === profile.urn}>
                  {savingUrn === profile.urn ? "Connecting..." : "Connect"}
                </Button>
              </CardHeader>
            </Card>

            <div className="pt-2">
              <h2 className="mb-2 text-sm font-semibold text-muted-foreground">
                Organization pages you administer
              </h2>
              {organizations.length === 0 ? (
                <Card>
                  <CardContent className="py-6 text-center text-sm text-muted-foreground">
                    No organization pages found for this account. Only your profile is available.
                  </CardContent>
                </Card>
              ) : (
                organizations.map((org) => (
                  <Card key={org.urn} className="mb-3">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                          <Building2 className="h-5 w-5" />
                        </div>
                        <div>
                          <CardTitle className="text-base">{org.name}</CardTitle>
                          <CardDescription className="text-sm">
                            {org.urn.includes("organization") ? "LinkedIn Page" : org.urn}
                          </CardDescription>
                        </div>
                      </div>
                      {org.urn === savingUrn ? (
                        <span className="inline-flex items-center gap-1 text-sm text-green-600">
                          <CheckCircle2 className="h-4 w-4" /> Connecting...
                        </span>
                      ) : (
                        <Button type="button" onClick={() => handleSave(org, "organization")} disabled={savingUrn !== null}>
                          Connect
                        </Button>
                      )}
                    </CardHeader>
                  </Card>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
