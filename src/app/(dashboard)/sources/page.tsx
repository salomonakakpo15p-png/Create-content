"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/utils/supabase/client";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { DashboardLayout } from "@/components/dashboard-layout";
import { toast } from "sonner";
import {
  Plus,
  Trash2,
  Video,
  MessageCircle,
  Briefcase,
  Rss,
  Globe,
  Newspaper,
  Loader2,
  RefreshCw,
  Sparkles,
  Link2,
  User,
  AlertCircle,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";

interface Source {
  id: string;
  name: string;
  url: string;
  type: string;
  category: string;
  is_active: boolean;
  is_personal: boolean;
  created_at: string;
}

const SOURCE_TYPES = [
  { value: "youtube", label: "YouTube", icon: Video, color: "text-red-500" },
  { value: "twitter", label: "Twitter/X", icon: MessageCircle, color: "text-blue-400" },
  { value: "linkedin", label: "LinkedIn", icon: Briefcase, color: "text-blue-600" },
  { value: "rss", label: "RSS", icon: Rss, color: "text-orange-500" },
  { value: "blog", label: "Blog", icon: Newspaper, color: "text-green-500" },
  { value: "website", label: "Website", icon: Globe, color: "text-purple-500" },
];

const CATEGORIES = [
  { value: "general", label: "General", emoji: "📌" },
  { value: "tech", label: "Tech", emoji: "💻" },
  { value: "ai", label: "AI / ML", emoji: "🤖" },
  { value: "business", label: "Business", emoji: "💼" },
  { value: "marketing", label: "Marketing", emoji: "📢" },
  { value: "design", label: "Design", emoji: "🎨" },
  { value: "devtools", label: "DevTools", emoji: "🔧" },
  { value: "startup", label: "Startup", emoji: "🚀" },
];

const PRESET_SOURCES: Record<string, { name: string; url: string; type: string; category: string }[]> = {
  tech: [
    { name: "TechCrunch", url: "https://techcrunch.com/feed/", type: "rss", category: "tech" },
    { name: "The Verge", url: "https://www.theverge.com/rss/index.xml", type: "rss", category: "tech" },
    { name: "Hacker News", url: "https://news.ycombinator.com", type: "website", category: "tech" },
    { name: "Ars Technica", url: "https://feeds.arstechnica.com/arstechnica/index", type: "rss", category: "tech" },
  ],
  ai: [
    { name: "OpenAI Blog", url: "https://openai.com/blog", type: "blog", category: "ai" },
    { name: "Anthropic Blog", url: "https://www.anthropic.com/news", type: "blog", category: "ai" },
    { name: "Google AI Blog", url: "https://blog.google/technology/ai/", type: "blog", category: "ai" },
    { name: "Hugging Face Blog", url: "https://huggingface.co/blog", type: "blog", category: "ai" },
  ],
  devtools: [
    { name: "GitHub Trending", url: "https://github.com/trending", type: "website", category: "devtools" },
    { name: "Product Hunt", url: "https://www.producthunt.com", type: "website", category: "devtools" },
    { name: "Dev.to", url: "https://dev.to", type: "blog", category: "devtools" },
  ],
  marketing: [
    { name: "HubSpot Blog", url: "https://blog.hubspot.com", type: "blog", category: "marketing" },
    { name: "Moz Blog", url: "https://moz.com/blog", type: "blog", category: "marketing" },
  ],
};

export default function SourcesPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [type, setType] = useState("rss");
  const [category, setCategory] = useState("general");
  const [isPersonal, setIsPersonal] = useState(false);
  const [personalDescription, setPersonalDescription] = useState("");
  
  const supabase = createClient();

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/login");
  };

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setUser(user);
        setUserId(user.id);
        fetchSources(user.id);
      }
    };
    getUser();
  }, []);

  const fetchSources = async (uid: string) => {
    setLoading(true);
    const { data } = await supabase
      .from("sources")
      .select("*")
      .eq("user_id", uid)
      .order("created_at", { ascending: false });
    setSources(data || []);
    setLoading(false);
  };

  const handleAddSource = async () => {
    if (!name.trim() || !url.trim() || !userId) {
      toast.error(t("common.error"));
      return;
    }

    setAdding(true);
    try {
      const { error } = await supabase.from("sources").insert({
        user_id: userId,
        name: name.trim(),
        url: url.trim(),
        type,
        category,
        is_personal: isPersonal,
        metadata: isPersonal ? { description: personalDescription } : {},
      });

      if (error) throw error;

      toast.success(t("common.success"));
      setName("");
      setUrl("");
      setPersonalDescription("");
      setIsPersonal(false);
      fetchSources(userId);
    } catch (err) {
      console.error("Add source error:", err);
      toast.error(t("common.error"));
    } finally {
      setAdding(false);
    }
  };

  const handleAddPreset = async (preset: { name: string; url: string; type: string; category: string }) => {
    if (!userId) return;
    
    try {
      const { error } = await supabase.from("sources").insert({
        ...preset,
        user_id: userId,
        is_personal: false,
      });
      if (error) throw error;
      toast.success(`✓ ${preset.name}`);
      fetchSources(userId);
    } catch (err) {
      console.error("Add preset error:", err);
      toast.error(t("common.error"));
    }
  };

  const handleDeleteSource = async (id: string) => {
    try {
      const { error } = await supabase.from("sources").delete().eq("id", id);
      if (error) throw error;
      setSources(sources.filter((s) => s.id !== id));
      toast.success(t("common.success"));
    } catch {
      toast.error(t("common.error"));
    }
  };

  const handleToggleActive = async (id: string, isActive: boolean) => {
    try {
      const { error } = await supabase
        .from("sources")
        .update({ is_active: !isActive })
        .eq("id", id);
      if (error) throw error;
      if (userId) fetchSources(userId);
    } catch {
      toast.error(t("common.error"));
    }
  };

  const handleFetchAll = async () => {
    setFetching(true);
    await new Promise((resolve) => setTimeout(resolve, 2000));
    toast.success(t("sources.refreshed"));
    setFetching(false);
  };

  const getSourceIcon = (type: string) => {
    const sourceType = SOURCE_TYPES.find((st) => st.value === type);
    return sourceType ? sourceType.icon : Globe;
  };

  const getSourceColor = (type: string) => {
    const sourceType = SOURCE_TYPES.find((st) => st.value === type);
    return sourceType ? sourceType.color : "text-gray-500";
  };

  const personalSources = sources.filter((s) => s.is_personal);
  const externalSources = sources.filter((s) => !s.is_personal);

  return (
    <DashboardLayout user={user || { email: "" }} onSignOut={handleSignOut}>
      <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t("sources.title")}</h1>
          <p className="text-muted-foreground">{t("sources.subtitle")}</p>
        </div>
        <Button onClick={handleFetchAll} disabled={fetching}>
          {fetching ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="mr-2 h-4 w-4" />
          )}
          {t("common.refreshAll")}
        </Button>
      </div>

      <Tabs defaultValue="personal" className="space-y-4">
        <TabsList>
          <TabsTrigger value="personal" className="flex items-center gap-2">
            <User className="h-4 w-4" />
            {t("sources.personal.title")} ({personalSources.length})
          </TabsTrigger>
          <TabsTrigger value="external" className="flex items-center gap-2">
            <Globe className="h-4 w-4" />
            {t("sources.external.title")} ({externalSources.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="personal" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("sources.personal.title")}</CardTitle>
              <CardDescription>{t("sources.personal.description")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Alert className="bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800">
                <AlertCircle className="h-4 w-4 text-blue-500" />
                <p className="text-sm">{t("sources.personal.alert")}</p>
              </Alert>
              
              <div className="space-y-2">
                <Label>{t("common.name")}</Label>
                <Input
                  placeholder="e.g. My Company Website"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("common.url")}</Label>
                <Input
                  placeholder="https://mycompany.com"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("common.description")}</Label>
                <Textarea
                  placeholder="..."
                  value={personalDescription}
                  onChange={(e) => setPersonalDescription(e.target.value)}
                  rows={2}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{t("common.type")}</Label>
                  <Select value={type} onValueChange={setType}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SOURCE_TYPES.map((st) => (
                        <SelectItem key={st.value} value={st.value}>
                          <span className="flex items-center gap-2">
                            <st.icon className={`h-4 w-4 ${st.color}`} />
                            {st.label}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>{t("common.category")}</Label>
                  <Select value={category} onValueChange={setCategory}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map((c) => (
                        <SelectItem key={c.value} value={c.value}>
                          <span className="flex items-center gap-2">
                            <span>{c.emoji}</span>
                            {c.label}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Button 
                onClick={() => { setIsPersonal(true); handleAddSource(); }} 
                disabled={adding} 
                className="w-full"
              >
                {adding ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="mr-2 h-4 w-4" />
                )}
                {t("sources.personal.addButton")}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("sources.personal.title")}</CardTitle>
            </CardHeader>
            <CardContent>
              {personalSources.length === 0 ? (
                <p className="text-center py-8 text-muted-foreground">
                  {t("sources.personal.empty")}
                </p>
              ) : (
                <div className="space-y-2">
                  {personalSources.map((source) => {
                    const Icon = getSourceIcon(source.type);
                    const color = getSourceColor(source.type);
                    return (
                      <div
                        key={source.id}
                        className={`flex items-center justify-between rounded-lg border p-3 ${
                          !source.is_active ? "opacity-50" : ""
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-500/10">
                            <Icon className={`h-4 w-4 ${color}`} />
                          </div>
                          <div>
                            <p className="text-sm font-medium">{source.name}</p>
                            <p className="text-xs text-muted-foreground truncate max-w-[200px]">
                              {source.url}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="secondary" className="text-xs bg-blue-100 text-blue-700">
                            <Link2 className="h-3 w-3 mr-1" />
                            {t("common.personal")}
                          </Badge>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleToggleActive(source.id, source.is_active)}
                          >
                            {source.is_active ? "✓" : "○"}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDeleteSource(source.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="external" className="space-y-4">
          <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
            <Card>
              <CardHeader>
                <CardTitle>{t("sources.external.title")}</CardTitle>
                <CardDescription>{t("sources.external.description")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label>{t("common.name")}</Label>
                  <Input
                    placeholder="e.g. TechCrunch"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("common.url")}</Label>
                  <Input
                    placeholder="https://example.com/feed"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>{t("common.type")}</Label>
                    <Select value={type} onValueChange={setType}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SOURCE_TYPES.map((st) => (
                          <SelectItem key={st.value} value={st.value}>
                            <span className="flex items-center gap-2">
                              <st.icon className={`h-4 w-4 ${st.color}`} />
                              {st.label}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>{t("common.category")}</Label>
                    <Select value={category} onValueChange={setCategory}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CATEGORIES.map((c) => (
                          <SelectItem key={c.value} value={c.value}>
                            <span className="flex items-center gap-2">
                              <span>{c.emoji}</span>
                              {c.label}
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <Button onClick={() => { setIsPersonal(false); handleAddSource(); }} disabled={adding} className="w-full">
                  {adding ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="mr-2 h-4 w-4" />
                  )}
                  {t("sources.external.addButton")}
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-amber-500" />
                  {t("sources.presets.title")}
                </CardTitle>
                <CardDescription>{t("sources.presets.description")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {Object.entries(PRESET_SOURCES).map(([cat, presets]) => (
                  <div key={cat} className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground uppercase">
                      {CATEGORIES.find((c) => c.value === cat)?.emoji}{" "}
                      {CATEGORIES.find((c) => c.value === cat)?.label}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {presets.map((preset) => (
                        <Button
                          key={preset.name}
                          variant="outline"
                          size="sm"
                          onClick={() => handleAddPreset(preset)}
                          disabled={sources.some((s) => s.url === preset.url)}
                        >
                          {preset.name}
                        </Button>
                      ))}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>{t("sources.active")} ({externalSources.filter((s) => s.is_active).length})</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : externalSources.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  {t("sources.external.empty")}
                </div>
              ) : (
                <div className="space-y-2">
                  {externalSources.map((source) => {
                    const Icon = getSourceIcon(source.type);
                    const color = getSourceColor(source.type);
                    const categoryInfo = CATEGORIES.find((c) => c.value === source.category);

                    return (
                      <div
                        key={source.id}
                        className={`flex items-center justify-between rounded-lg border p-3 ${
                          !source.is_active ? "opacity-50" : ""
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted">
                            <Icon className={`h-4 w-4 ${color}`} />
                          </div>
                          <div>
                            <p className="text-sm font-medium">{source.name}</p>
                            <p className="text-xs text-muted-foreground truncate max-w-[200px]">
                              {source.url}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="secondary" className="text-xs">
                            {categoryInfo?.emoji} {categoryInfo?.label}
                          </Badge>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleToggleActive(source.id, source.is_active)}
                          >
                            {source.is_active ? "✓" : "○"}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDeleteSource(source.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      </div>
    </DashboardLayout>
  );
}
