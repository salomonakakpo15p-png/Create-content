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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  Plus,
  Trash2,
  Loader2,
  Settings,
  Globe,
  Cpu,
  Save,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard-layout";

interface ApiProvider {
  id: string;
  name: string;
  base_url: string;
  api_key: string | null;
  wire_api: string;
  is_active: boolean;
  priority: number;
  models: string[];
  config: Record<string, unknown> | null;
  created_at: string;
}

const PRESET_PROVIDERS = [
  {
    name: "Imole",
    base_url: "https://api.imole.app/v1",
    wire_api: "responses",
    models: ["gpt-5.4", "gpt-5.4-mini", "gpt-5.5", "gpt-5.4-pro"],
    config: { description: "Primary provider - GPT models via Imole" },
  },
  {
    name: "OpenRouter",
    base_url: "https://openrouter.ai/api/v1",
    wire_api: "chat_completions",
    models: ["openai/gpt-4o", "anthropic/claude-3.5-sonnet", "google/gemini-pro"],
    config: { description: "Multi-model gateway - Access to many providers" },
  },
  {
    name: "OpenAI",
    base_url: "https://api.openai.com/v1",
    wire_api: "chat_completions",
    models: ["gpt-4o", "gpt-4o-mini", "gpt-4-turbo"],
    config: { description: "Direct OpenAI API" },
  },
  {
    name: "Anthropic",
    base_url: "https://api.anthropic.com/v1",
    wire_api: "chat_completions",
    models: ["claude-3-5-sonnet-20241022", "claude-3-haiku-20240307"],
    config: { description: "Claude models by Anthropic" },
  },
  {
    name: "Google AI",
    base_url: "https://generativelanguage.googleapis.com/v1",
    wire_api: "chat_completions",
    models: ["gemini-pro", "gemini-1.5-flash"],
    config: { description: "Google Gemini models" },
  },
];

export default function AdminProvidersPage() {
  const router = useRouter();
  const supabase = createClient();
  const [providers, setProviders] = useState<ApiProvider[]>([]);
  const [user, setUser] = useState<{ email?: string; full_name?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showAddDialog, setShowAddDialog] = useState(false);
  
  // Form state
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [wireApi, setWireApi] = useState("responses");
  const [priority, setPriority] = useState("1");
  const [models, setModels] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    fetchProviders();
  }, []);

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
  }, [router, supabase]);

  async function fetchProviders() {
    setLoading(true);
    const { data } = await supabase
      .from("api_providers")
      .select("*")
      .order("priority", { ascending: true });
    setProviders(data || []);
    setLoading(false);
  }

  const resetForm = () => {
    setName("");
    setBaseUrl("");
    setApiKey("");
    setWireApi("responses");
    setPriority("1");
    setModels("");
    setDescription("");
    setEditingId(null);
  };

  const handleAddPreset = async (preset: typeof PRESET_PROVIDERS[0]) => {
    try {
      const { error } = await supabase.from("api_providers").insert({
        name: preset.name,
        base_url: preset.base_url,
        wire_api: preset.wire_api,
        models: preset.models,
        config: preset.config,
        priority: providers.length + 1,
      });
      if (error) throw error;
      toast.success(`Added ${preset.name}`);
      fetchProviders();
    } catch (err) {
      console.error(err);
      toast.error("Failed to add provider");
    }
  };

  const handleSave = async () => {
    if (!name.trim() || !baseUrl.trim()) {
      toast.error("Name and Base URL are required");
      return;
    }

    setSaving(true);
    try {
      const modelsArray = models.split(",").map((m) => m.trim()).filter(Boolean);
      
      const providerData = {
        name: name.trim(),
        base_url: baseUrl.trim(),
        api_key: apiKey.trim() || null,
        wire_api: wireApi,
        priority: parseInt(priority),
        models: modelsArray,
        config: { description },
      };

      if (editingId) {
        const { error } = await supabase
          .from("api_providers")
          .update(providerData)
          .eq("id", editingId);
        if (error) throw error;
        toast.success("Provider updated");
      } else {
        const { error } = await supabase.from("api_providers").insert(providerData);
        if (error) throw error;
        toast.success("Provider added");
      }

      resetForm();
      setShowAddDialog(false);
      fetchProviders();
    } catch (err) {
      console.error(err);
      toast.error("Failed to save provider");
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (provider: ApiProvider) => {
    const providerDescription = provider.config?.description;
    setEditingId(provider.id);
    setName(provider.name);
    setBaseUrl(provider.base_url);
    setApiKey(provider.api_key || "");
    setWireApi(provider.wire_api);
    setPriority(String(provider.priority));
    setModels(provider.models.join(", "));
    setDescription(typeof providerDescription === "string" ? providerDescription : "");
    setShowAddDialog(true);
  };

  const handleDelete = async (id: string) => {
    try {
      const { error } = await supabase.from("api_providers").delete().eq("id", id);
      if (error) throw error;
      setProviders(providers.filter((p) => p.id !== id));
      toast.success("Provider deleted");
    } catch {
      toast.error("Failed to delete provider");
    }
  };

  const handleToggleActive = async (id: string, isActive: boolean) => {
    try {
      const { error } = await supabase
        .from("api_providers")
        .update({ is_active: !isActive })
        .eq("id", id);
      if (error) throw error;
      fetchProviders();
    } catch {
      toast.error("Failed to update provider");
    }
  };

  const handleTestProvider = async (provider: ApiProvider) => {
    toast.loading("Testing provider...", { id: "test-provider" });
    
    try {
      const response = await fetch("/api/test-provider", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseUrl: provider.base_url,
          apiKey: provider.api_key,
          wireApi: provider.wire_api,
          model: provider.models[0],
        }),
      });

      const data = await response.json();
      
      if (data.success) {
        toast.success(`Provider works! Model: ${data.model}`, { id: "test-provider" });
      } else {
        toast.error(`Failed: ${data.error}`, { id: "test-provider" });
      }
    } catch {
      toast.error("Test failed", { id: "test-provider" });
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <DashboardLayout user={user} onSignOut={handleSignOut}>
      <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">API Providers</h1>
          <p className="text-muted-foreground">
            Configure AI providers and models for content generation
          </p>
        </div>
        <Dialog open={showAddDialog} onOpenChange={(open) => { setShowAddDialog(open); if (!open) resetForm(); }}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Add Provider
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{editingId ? "Edit Provider" : "Add Provider"}</DialogTitle>
              <DialogDescription>
                Configure an AI API provider
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label>Provider Name *</Label>
                <Input
                  placeholder="e.g. OpenRouter"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Base URL *</Label>
                <Input
                  placeholder="https://api.example.com/v1"
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>API Key</Label>
                <Input
                  type="password"
                  placeholder="sk-..."
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Wire API</Label>
                  <Select value={wireApi} onValueChange={setWireApi}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="responses">Responses</SelectItem>
                      <SelectItem value="chat_completions">Chat Completions</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Priority</Label>
                  <Input
                    type="number"
                    min="1"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Models (comma-separated)</Label>
                <Input
                  placeholder="gpt-4o, gpt-4o-mini, claude-3.5-sonnet"
                  value={models}
                  onChange={(e) => setModels(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Description</Label>
                <Textarea
                  placeholder="Provider description..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => { setShowAddDialog(false); resetForm(); }}>
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={saving}>
                {saving ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-2 h-4 w-4" />
                )}
                {editingId ? "Update" : "Add"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Quick Add Presets */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-blue-500" />
            Quick Add Providers
          </CardTitle>
          <CardDescription>One-click to add popular AI providers</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {PRESET_PROVIDERS.map((preset) => (
              <Button
                key={preset.name}
                variant="outline"
                size="sm"
                onClick={() => handleAddPreset(preset)}
                disabled={providers.some((p) => p.name === preset.name)}
              >
                {preset.name}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Active Providers */}
      <Card>
        <CardHeader>
          <CardTitle>Active Providers ({providers.filter((p) => p.is_active).length})</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : providers.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No providers configured. Add one above.
            </div>
          ) : (
            <div className="space-y-3">
              {providers.map((provider) => (
                <div
                  key={provider.id}
                  className={`flex items-center justify-between rounded-lg border p-4 ${
                    !provider.is_active ? "opacity-50" : ""
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                      <Globe className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium">{provider.name}</p>
                        <Badge variant="secondary" className="text-xs">
                          P{provider.priority}
                        </Badge>
                        <Badge variant="outline" className="text-xs">
                          {provider.wire_api}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">{provider.base_url}</p>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {provider.models.map((model) => (
                          <Badge key={model} variant="secondary" className="text-xs">
                            {model}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleTestProvider(provider)}
                    >
                      Test
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleEdit(provider)}
                    >
                      <Settings className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleToggleActive(provider.id, provider.is_active)}
                    >
                      {provider.is_active ? "✓" : "○"}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(provider.id)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
      </div>
    </DashboardLayout>
  );
}
