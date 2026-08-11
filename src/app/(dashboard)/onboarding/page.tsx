"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Globe,
  Rocket,
  Sparkles,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { createClient } from "@/utils/supabase/client";
import { useI18n } from "@/i18n/provider";

interface OnboardingData {
  displayName: string;
  companyName: string;
  role: string;
  niches: string[];
  platforms: string[];
}

const STEPS = [
  { id: "welcome", titleKey: "onboarding.welcome.title", icon: Sparkles },
  { id: "profile", titleKey: "onboarding.profile.title", icon: Users },
  { id: "brand", titleKey: "onboarding.niches.title", icon: Building2 },
  { id: "platforms", titleKey: "onboarding.platforms.title", icon: Globe },
  { id: "ready", titleKey: "onboarding.ready.title", icon: Rocket },
];

const ROLE_SUGGESTIONS = [
  "CEO / Founder",
  "Marketing Manager",
  "Content Creator",
  "Freelancer",
  "Student",
  "Developer",
  "Designer",
  "Consultant",
];

const NICHE_SUGGESTIONS = [
  "AI",
  "Business",
  "Education",
  "Technology",
  "Marketing",
  "Finance",
  "Health",
  "Lifestyle",
  "Sports",
  "Gaming",
  "Music",
  "Art",
  "Travel",
  "Food",
  "Fashion",
  "Agriculture",
  "AgriTech",
  "Sante",
  "Economie",
  "Web3",
  "Crypto",
  "SaaS",
  "E-commerce",
  "Productivite",
  "Mental Health",
  "Sustainability",
  "Real Estate",
  "Automotive",
  "Beauty",
  "Parenting",
  "Photography",
  "Design",
  "DevTools",
  "Startup",
  "Freelance",
];

const PLATFORM_OPTIONS = [
  { value: "linkedin", label: "LinkedIn", icon: "💼" },
  { value: "twitter", label: "X (Twitter)", icon: "𝕏" },
  { value: "instagram", label: "Instagram", icon: "📷" },
  { value: "tiktok", label: "TikTok", icon: "🎵" },
  { value: "youtube", label: "YouTube", icon: "▶️" },
  { value: "telegram", label: "Telegram", icon: "✈️" },
];

export default function OnboardingPage() {
  const router = useRouter();
  const supabase = createClient();
  const { t } = useI18n();
  const [currentStep, setCurrentStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);

  const [data, setData] = useState<OnboardingData>({
    displayName: "",
    companyName: "",
    role: "",
    niches: [],
    platforms: [],
  });

  useEffect(() => {
    const getUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        setUserId(user.id);
        setData((prev) => ({
          ...prev,
          displayName: user.user_metadata?.full_name || user.email?.split("@")[0] || "",
        }));
      }
    };

    getUser();
  }, [supabase]);

  const progress = ((currentStep + 1) / STEPS.length) * 100;

  const handleNext = () => {
    if (currentStep < STEPS.length - 1) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handleBack = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const toggleNiche = (niche: string) => {
    setData((prev) => ({
      ...prev,
      niches: prev.niches.includes(niche)
        ? prev.niches.filter((n) => n !== niche)
        : [...prev.niches, niche],
    }));
  };

  const togglePlatform = (platform: string) => {
    setData((prev) => ({
      ...prev,
      platforms: prev.platforms.includes(platform)
        ? prev.platforms.filter((p) => p !== platform)
        : [...prev.platforms, platform],
    }));
  };

  const handleComplete = async () => {
    setLoading(true);

    try {
      if (userId) {
        await supabase.auth.updateUser({
          data: {
            full_name: data.displayName,
            company: data.companyName,
            role: data.role,
            onboarding_completed: true,
          },
        });

        if (data.niches.length > 0) {
          await supabase.from("brands").insert({
            user_id: userId,
            name: data.companyName || `${data.displayName}'s Brand`,
            type: "personal",
            description: "",
            tone: "professional",
            niches: data.niches,
            audience: "",
            platforms: data.platforms,
            social_links: [],
          });
        }
      }

      toast.success(t("onboarding.completed"));
      router.push("/dashboard");
    } catch {
      toast.error(t("onboarding.error"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-zinc-50 to-zinc-100 p-4 dark:from-zinc-900 dark:to-zinc-950">
      <div className="w-full max-w-2xl">
        <div className="mb-8">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-medium text-muted-foreground">
              {t("onboarding.step", { current: currentStep + 1, total: STEPS.length })}
            </span>
            <span className="text-sm font-medium text-muted-foreground">{t(STEPS[currentStep].titleKey)}</span>
          </div>
          <Progress value={progress} className="h-2" />
        </div>

        <div className="mb-8 flex justify-center">
          {STEPS.map((step, index) => (
            <div key={step.id} className="flex items-center">
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-full border-2 transition-colors ${
                  index < currentStep
                    ? "border-green-500 bg-green-500 text-white"
                    : index === currentStep
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-muted-foreground"
                }`}
              >
                {index < currentStep ? <Check className="h-5 w-5" /> : <step.icon className="h-5 w-5" />}
              </div>

              {index < STEPS.length - 1 && (
                <div className={`h-0.5 w-12 sm:w-20 ${index < currentStep ? "bg-green-500" : "bg-border"}`} />
              )}
            </div>
          ))}
        </div>

        <Card>
          <CardContent className="pt-6">
            {currentStep === 0 && (
              <div className="space-y-6 text-center">
                <div className="flex justify-center">
                  <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary/10">
                    <Sparkles className="h-10 w-10 text-primary" />
                  </div>
                </div>
                <div>
                  <h2 className="text-2xl font-bold">{t("onboarding.welcome.title")}</h2>
                  <p className="mt-2 text-muted-foreground">
                    {t("onboarding.welcome.subtitle")}
                  </p>
                </div>
                <Button onClick={handleNext} size="lg">
                  {t("onboarding.welcome.cta")}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            )}

            {currentStep === 1 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold">{t("onboarding.profile.title")}</h2>
                  <p className="text-muted-foreground">{t("onboarding.profile.subtitle")}</p>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label>{t("onboarding.profile.displayName")}</Label>
                    <Input
                      placeholder={t("onboarding.profile.displayNamePlaceholder")}
                      value={data.displayName}
                      onChange={(e) => setData({ ...data, displayName: e.target.value })}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>{t("onboarding.profile.company")}</Label>
                    <Input
                      placeholder={t("onboarding.profile.companyPlaceholder")}
                      value={data.companyName}
                      onChange={(e) => setData({ ...data, companyName: e.target.value })}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>{t("onboarding.profile.role")}</Label>
                    <div className="flex flex-wrap gap-2">
                      {ROLE_SUGGESTIONS.map((role) => (
                        <Button
                          key={role}
                          type="button"
                          variant={data.role === role ? "default" : "outline"}
                          size="sm"
                          onClick={() => setData({ ...data, role })}
                        >
                          {role}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {currentStep === 2 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold">{t("onboarding.niches.title")}</h2>
                  <p className="text-muted-foreground">{t("onboarding.niches.subtitle")}</p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {NICHE_SUGGESTIONS.map((niche) => (
                    <Button
                      key={niche}
                      type="button"
                      variant={data.niches.includes(niche) ? "default" : "outline"}
                      size="sm"
                      onClick={() => toggleNiche(niche)}
                    >
                      {niche}
                    </Button>
                  ))}
                </div>

                {data.niches.length > 0 && (
                  <p className="text-sm text-muted-foreground">{t("onboarding.niches.selectedCount", { count: data.niches.length })}</p>
                )}
              </div>
            )}

            {currentStep === 3 && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-xl font-bold">{t("onboarding.platforms.title")}</h2>
                  <p className="text-muted-foreground">{t("onboarding.platforms.subtitle")}</p>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {PLATFORM_OPTIONS.map((platform) => (
                    <Button
                      key={platform.value}
                      type="button"
                      variant={data.platforms.includes(platform.value) ? "default" : "outline"}
                      className="h-20 flex-col gap-2"
                      onClick={() => togglePlatform(platform.value)}
                    >
                      <span className="text-2xl">{platform.icon}</span>
                      <span>{platform.label}</span>
                    </Button>
                  ))}
                </div>
              </div>
            )}

            {currentStep === 4 && (
              <div className="space-y-6 text-center">
                <div className="flex justify-center">
                  <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-green-500/10">
                    <Rocket className="h-10 w-10 text-green-500" />
                  </div>
                </div>

                <div>
                  <h2 className="text-2xl font-bold">{t("onboarding.ready.title")}</h2>
                  <p className="mt-2 text-muted-foreground">
                    {t("onboarding.ready.subtitle")}
                  </p>
                </div>

                <div className="flex justify-center gap-4">
                  {data.niches.length > 0 && (
                    <div className="rounded-lg bg-muted p-4 text-left">
                      <p className="text-sm font-medium">{t("onboarding.ready.selectedNiches")}</p>
                      <p className="text-sm text-muted-foreground">{data.niches.join(", ")}</p>
                    </div>
                  )}

                  {data.platforms.length > 0 && (
                    <div className="rounded-lg bg-muted p-4 text-left">
                      <p className="text-sm font-medium">{t("onboarding.ready.platforms")}</p>
                      <p className="text-sm text-muted-foreground">{data.platforms.join(", ")}</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="mt-8 flex justify-between">
              <Button variant="outline" onClick={handleBack} disabled={currentStep === 0}>
                <ArrowLeft className="mr-2 h-4 w-4" />
                {t("onboarding.back")}
              </Button>

              {currentStep < STEPS.length - 1 ? (
                <Button onClick={handleNext}>
                  {t("onboarding.continue")}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              ) : (
                <Button onClick={handleComplete} disabled={loading}>
                  {loading ? "..." : t("onboarding.finish")}
                  <Rocket className="ml-2 h-4 w-4" />
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
