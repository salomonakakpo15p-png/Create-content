"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { createBrand } from "@/app/actions/brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DashboardLayout } from "@/components/dashboard-layout";
import {
  NichePills,
  SocialLinksInput,
  TonePills,
  PlatformPills,
  BrandTypeSelect,
  LogoUploader,
} from "@/components/brand-form";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import { useI18n } from "@/i18n/provider";
import { normalizeStringList, normalizeText } from "@/lib/text-normalization";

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
];

const AUDIENCE_SUGGESTIONS = [
  "Developpeurs",
  "Entrepreneurs",
  "Etudiants",
  "Professionnels",
  "Createurs de contenu",
  "Marketeurs",
  "Designers",
  "CEO/Dirigeants",
  "Freelances",
  "PME/TPE",
  "Startups",
  "Grandes entreprises",
];

export default function NewBrandPage() {
  const router = useRouter();
  const { t } = useI18n();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const [user, setUser] = useState<{
    email?: string;
    full_name?: string;
  } | null>(null);

  const [name, setName] = useState("");
  const [type, setType] = useState("personal");
  const [description, setDescription] = useState("");
  const [tones, setTones] = useState<string[]>([]);
  const [niches, setNiches] = useState<string[]>([]);
  const [audiences, setAudiences] = useState<string[]>([]);
  const [platforms, setPlatforms] = useState<string[]>([]);
  const [socialLinks, setSocialLinks] = useState<
    { platform: string; url: string }[]
  >([]);
  const [logoUrl, setLogoUrl] = useState("");

  useEffect(() => {
    const fetchUser = async () => {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();

      if (!authUser) {
        router.push("/login");
        return;
      }

      setUser({
        email: authUser.email || "",
        full_name: authUser.user_metadata?.full_name || "",
      });
    };

    fetchUser();
  }, [supabase, router]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) {
      toast.error(t("brand.toast.nameRequired"));
      return;
    }

    setLoading(true);
    try {
      const normalizedNiches = normalizeStringList(niches);
      const normalizedAudiences = normalizeStringList(audiences);

      await createBrand({
        name: normalizeText(name.trim()),
        type,
        description: normalizeText(description.trim()),
        tones,
        niches: normalizedNiches,
        audience: normalizedAudiences.join(", "),
        platforms,
        social_links: socialLinks,
        logo_url: logoUrl,
      });
      toast.success(t("brand.toast.created"));
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("brand.toast.creationError")
      );
      setLoading(false);
    }
  };

  if (!user) {
    return (
      <DashboardLayout user={{ email: "" }} onSignOut={() => {}}>
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout user={user} onSignOut={handleSignOut}>
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href="/dashboard">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <div>
            <h1 className="text-2xl font-bold">{t("brand.create.title")}</h1>
            <p className="text-muted-foreground">{t("brand.create.subtitle")}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{t("brand.basic.title")}</CardTitle>
              <CardDescription>{t("brand.basic.description")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>{t("common.logo")}</Label>
                <LogoUploader value={logoUrl} onChange={setLogoUrl} />
              </div>
              <div className="space-y-2">
                <Label>{t("brand.basic.name")} *</Label>
                <Input
                  placeholder={t("brand.basic.namePlaceholder")}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="h-10"
                />
              </div>
              <div className="space-y-2">
                <Label>{t("brand.basic.type")}</Label>
                <BrandTypeSelect value={type} onChange={setType} />
              </div>
              <div className="space-y-2">
                <Label>{t("brand.basic.descriptionLabel")}</Label>
                <Textarea
                  placeholder={t("brand.basic.descriptionPlaceholder")}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={3}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("brand.socialLinks.title")}</CardTitle>
              <CardDescription>
                {t("brand.socialLinks.description")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <SocialLinksInput links={socialLinks} onChange={setSocialLinks} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("brand.strategy.title")}</CardTitle>
              <CardDescription>{t("brand.strategy.description")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>{t("brand.strategy.tone")}</Label>
                <TonePills selected={tones} onChange={setTones} />
              </div>
              <div className="space-y-2">
                <Label>{t("brand.strategy.niches")}</Label>
                <NichePills
                  suggestions={NICHE_SUGGESTIONS}
                  selected={niches}
                  onChange={setNiches}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("brand.strategy.audience")}</Label>
                <NichePills
                  suggestions={AUDIENCE_SUGGESTIONS}
                  selected={audiences}
                  onChange={setAudiences}
                  customPlaceholder="Ajouter une audience..."
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("brand.platforms.title")}</CardTitle>
              <CardDescription>{t("brand.platforms.description")}</CardDescription>
            </CardHeader>
            <CardContent>
              <PlatformPills selected={platforms} onChange={setPlatforms} />
            </CardContent>
          </Card>

          <div className="flex justify-end gap-4">
            <Button type="button" variant="outline" asChild>
              <Link href="/dashboard">{t("common.cancel")}</Link>
            </Button>
            <Button type="submit" disabled={loading} className="min-w-[120px]">
              {loading ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              ) : (
                t("common.create")
              )}
            </Button>
          </div>
        </form>
      </div>
    </DashboardLayout>
  );
}
