"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { updateBrand, deleteBrand } from "@/app/actions/brand";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
import { ArrowLeft, Trash2, Sparkles, Loader2 } from "lucide-react";
import { useI18n } from "@/i18n/provider";
import type { Brand } from "@/lib/types";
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

export default function BrandDetailPage({ brand }: { brand: Brand }) {
  const router = useRouter();
  const { t, locale } = useI18n();
  const supabase = createClient();
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [user, setUser] = useState<{
    email?: string;
    full_name?: string;
  } | null>(null);

  const [name, setName] = useState(normalizeText(brand.name || ""));
  const [type, setType] = useState(brand.type);
  const [description, setDescription] = useState(
    normalizeText(brand.description || "")
  );
  const [tones, setTones] = useState<string[]>(
    brand.tones || (brand.tone ? [brand.tone] : [])
  );
  const [niches, setNiches] = useState<string[]>(
    normalizeStringList((brand.niches || []).map((value) => normalizeText(value)))
  );
  const [audiences, setAudiences] = useState<string[]>(
    normalizeStringList(
      (brand.audience ? brand.audience.split(",") : []).map((value) =>
        normalizeText(value.trim())
      )
    )
  );
  const [platforms, setPlatforms] = useState<string[]>(brand.platforms || []);
  const [socialLinks, setSocialLinks] = useState<
    { platform: string; url: string }[]
  >(brand.social_links || []);
  const [logoUrl, setLogoUrl] = useState(brand.logo_url || "");
  const [recentGeneratedDescriptions, setRecentGeneratedDescriptions] = useState<
    string[]
  >([]);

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

  const handleGenerateDescription = async () => {
    setGenerating(true);
    try {
      const response = await fetch("/api/generate-description", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brandName: name,
          socialLinks,
          niches,
          currentDescription: description,
          recentDescriptions: recentGeneratedDescriptions,
          language: locale,
        }),
      });
      const data = await response.json();
      if (data.description) {
        const nextDescription = normalizeText(data.description);
        const currentDescription = normalizeText(description);

        if (currentDescription) {
          setRecentGeneratedDescriptions((prev) => {
            const merged = [currentDescription, ...prev]
              .map((value) => normalizeText(value))
              .filter(Boolean);

            const unique: string[] = [];
            const seen = new Set<string>();
            for (const value of merged) {
              const key = value.toLowerCase();
              if (seen.has(key)) continue;
              seen.add(key);
              unique.push(value);
            }

            return unique.slice(0, 5);
          });
        }

        setDescription(nextDescription);
        toast.success(t("brand.toast.descriptionGenerated"));
      } else {
        toast.error(t("brand.toast.descriptionError"));
      }
    } catch {
      toast.error(t("brand.toast.descriptionError"));
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const normalizedNiches = normalizeStringList(niches);
      const normalizedAudiences = normalizeStringList(audiences);

      await updateBrand(brand.id, {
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
      toast.success(t("brand.toast.updated"));
      router.refresh();
    } catch {
      toast.error(t("brand.toast.updateError"));
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await deleteBrand(brand.id);
      toast.success(t("brand.toast.deleted"));
    } catch {
      toast.error(t("brand.toast.deleteError"));
      setDeleting(false);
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
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" asChild>
              <Link href="/dashboard">
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </Button>
            <div>
              <h1 className="text-2xl font-bold">{t("brand.edit.title")}</h1>
              <p className="text-muted-foreground">{brand.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" asChild>
              <Link href={`/brand/${brand.id}/channels`}>
                {t("brand.edit.channels")}
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href={`/brand/${brand.id}/generate`}>
                {t("brand.edit.generateContent")}
              </Link>
            </Button>
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="destructive" size="icon">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t("brand.delete.title")}</DialogTitle>
                  <DialogDescription>
                    {t("brand.delete.description")}
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button variant="outline" onClick={() => {}}>
                    {t("common.cancel")}
                  </Button>
                  <Button
                    variant="destructive"
                    onClick={handleDelete}
                    disabled={deleting}
                  >
                    {deleting ? "..." : t("common.delete")}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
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
                <BrandTypeSelect
                  value={type}
                  onChange={(value) =>
                    setType(value as "personal" | "company" | "creator")
                  }
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>{t("brand.basic.descriptionLabel")}</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleGenerateDescription}
                    disabled={generating || !name.trim()}
                  >
                    {generating ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="mr-2 h-4 w-4" />
                    )}
                    {t("brand.toast.generateWithAI")}
                  </Button>
                </div>
                <Textarea
                  placeholder={t("brand.basic.descriptionPlaceholder")}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={4}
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
                t("common.save")
              )}
            </Button>
          </div>
        </form>
      </div>
    </DashboardLayout>
  );
}
