"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/utils/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { AlertCircle, CheckCircle2, ExternalLink, Plus, Share2, Trash2 } from "lucide-react";

type ChannelType = "telegram" | "facebook" | "instagram" | "x" | "linkedin" | "tiktok";
type ChannelPurpose = "publishing" | "validation" | "both";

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

interface ChannelConnectorProps {
  brandId: string;
  channels: Channel[];
  onChannelsChange: (channels: Channel[]) => void;
}

type PlatformDefinition = {
  value: ChannelType;
  label: string;
  tokenLabel: string;
  tokenPlaceholder: string;
  targetLabel: string;
  targetPlaceholder: string;
  targetRequired: boolean;
  helper: string;
  docsUrl: string;
};

const PLATFORMS: PlatformDefinition[] = [
  {
    value: "telegram",
    label: "Telegram",
    tokenLabel: "Bot token",
    tokenPlaceholder: "123456789:AA....",
    targetLabel: "Chat ID / Channel username",
    targetPlaceholder: "-1001234567890 or @my_channel",
    targetRequired: true,
    helper: "Create a bot with @BotFather, invite it to your channel/group, then provide chat ID.",
    docsUrl: "https://core.telegram.org/bots/api",
  },
  {
    value: "facebook",
    label: "Facebook",
    tokenLabel: "Page access token",
    tokenPlaceholder: "EAAG....",
    targetLabel: "Page ID",
    targetPlaceholder: "1234567890",
    targetRequired: true,
    helper: "Use a Page access token with permission to publish on the selected Facebook Page.",
    docsUrl: "https://developers.facebook.com/docs/pages-api",
  },
  {
    value: "instagram",
    label: "Instagram",
    tokenLabel: "Long-lived access token",
    tokenPlaceholder: "IGQVJ....",
    targetLabel: "Instagram user ID",
    targetPlaceholder: "1784....",
    targetRequired: true,
    helper: "Instagram auto-publish needs an Instagram Business account linked to a Facebook Page.",
    docsUrl: "https://developers.facebook.com/docs/instagram-platform/content-publishing-api",
  },
  {
    value: "x",
    label: "X",
    tokenLabel: "Bearer/User token",
    tokenPlaceholder: "AAAAAAAA....",
    targetLabel: "Account ID (optional)",
    targetPlaceholder: "2244994945",
    targetRequired: false,
    helper: "Token must allow creating tweets. App-only bearer tokens cannot post.",
    docsUrl: "https://developer.x.com/en/docs/twitter-api/tweets/manage-tweets/introduction",
  },
  {
    value: "linkedin",
    label: "LinkedIn",
    tokenLabel: "Access token",
    tokenPlaceholder: "AQX....",
    targetLabel: "Author URN",
    targetPlaceholder: "urn:li:person:... or urn:li:organization:...",
    targetRequired: true,
    helper: "Use the \"Connect LinkedIn\" button to authorize your profile or an organization page with OAuth, or paste a token and author URN manually.",
    docsUrl: "https://learn.microsoft.com/linkedin/marketing/community-management/shares/ugc-post-api",
  },
  {
    value: "tiktok",
    label: "TikTok",
    tokenLabel: "Access token",
    tokenPlaceholder: "aaa....",
    targetLabel: "Open ID (automatique)",
    targetPlaceholder: "Automatic via OAuth",
    targetRequired: false,
    helper: "Use the \"Connect TikTok\" button to authorize the account with OAuth. Auto-publishing posts video content.",
    docsUrl: "https://developers.tiktok.com/doc/content-posting-api-get-started",
  },
];

const PLATFORM_LABELS: Record<string, string> = {
  telegram: "Telegram",
  facebook: "Facebook",
  instagram: "Instagram",
  x: "X",
  twitter: "X",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
};

function maskSecret(secret?: string | null): string {
  if (!secret) return "not set";
  const trimmed = secret.trim();
  if (trimmed.length <= 8) return "********";
  return `${trimmed.slice(0, 4)}...${trimmed.slice(-4)}`;
}

function buildConfig(
  type: ChannelType,
  channelId: string,
  purpose: ChannelPurpose
): Record<string, unknown> {
  const base: Record<string, unknown> = { purpose };
  if (type === "telegram") {
    return channelId ? { ...base, chat_id: channelId } : base;
  }
  if (type === "facebook") {
    return channelId ? { ...base, page_id: channelId } : base;
  }
  if (type === "instagram") {
    return channelId ? { ...base, instagram_user_id: channelId } : base;
  }
  if (type === "linkedin") {
    return channelId ? { ...base, author_urn: channelId } : base;
  }
  return channelId ? { ...base, account_id: channelId } : base;
}

const PURPOSE_LABELS: Record<string, string> = {
  publishing: "Publication",
  validation: "Validation",
  both: "Validation + Publication",
};

export function ChannelConnector({
  brandId,
  channels,
  onChannelsChange,
}: ChannelConnectorProps) {
  const supabase = createClient();

  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [selectedType, setSelectedType] = useState<ChannelType>("telegram");
  const [purpose, setPurpose] = useState<ChannelPurpose>("both");
  const [name, setName] = useState("");
  const [channelId, setChannelId] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [refreshToken, setRefreshToken] = useState("");
  const [expiresAt, setExpiresAt] = useState("");

  const selectedPlatform = useMemo(
    () => PLATFORMS.find((platform) => platform.value === selectedType) || PLATFORMS[0],
    [selectedType]
  );

  const resetForm = () => {
    setName("");
    setChannelId("");
    setAccessToken("");
    setRefreshToken("");
    setExpiresAt("");
  };

  const handleConnectFacebook = async () => {
    if (loading) return;
    setLoading(true);
    let navigating = false;
    try {
      const response = await fetch("/api/channels/facebook/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };

      if (!response.ok || !payload.url) {
        toast.error(payload.error || "Failed to start Facebook connection.");
        return;
      }

      navigating = true;
      window.location.assign(payload.url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to start Facebook connection.");
    } finally {
      if (!navigating) setLoading(false);
    }
  };

  const handleConnectTikTok = async () => {
    if (loading) return;
    setLoading(true);
    let navigating = false;
    try {
      const response = await fetch("/api/channels/tiktok/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };

      if (!response.ok || !payload.url) {
        toast.error(payload.error || "Failed to start TikTok connection.");
        return;
      }

      navigating = true;
      window.location.assign(payload.url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to start TikTok connection.");
    } finally {
      if (!navigating) setLoading(false);
    }
  };

  const handleConnectLinkedIn = async () => {
    if (loading) return;
    setLoading(true);
    let navigating = false;
    try {
      const response = await fetch("/api/channels/linkedin/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };

      if (!response.ok || !payload.url) {
        toast.error(payload.error || "Failed to start LinkedIn connection.");
        return;
      }

      navigating = true;
      window.location.assign(payload.url);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to start LinkedIn connection.");
    } finally {
      if (!navigating) setLoading(false);
    }
  };

  const handleTestConnection = async () => {
    if (!accessToken.trim()) {
      toast.error("Access token is required.");
      return;
    }

    if (selectedPlatform.targetRequired && !channelId.trim()) {
      toast.error(`${selectedPlatform.targetLabel} is required.`);
      return;
    }

    setTesting(true);
    try {
      const response = await fetch("/api/channels/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: selectedType,
          accessToken: accessToken.trim(),
          channelId: channelId.trim() || undefined,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        toast.error(payload.error || "Connection test failed.");
        return;
      }

      toast.success(payload.message || "Connection successful.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Connection test failed.");
    } finally {
      setTesting(false);
    }
  };

  const handleAddChannel = async () => {
    if (!accessToken.trim()) {
      toast.error("Access token is required.");
      return;
    }

    if (selectedPlatform.targetRequired && !channelId.trim()) {
      toast.error(`${selectedPlatform.targetLabel} is required.`);
      return;
    }

    setLoading(true);
    try {
      const payload = {
        brand_id: brandId,
        type: selectedType,
        name: name.trim() || `${selectedPlatform.label} Channel`,
        channel_id: channelId.trim() || null,
        token: accessToken.trim(),
        access_token: accessToken.trim(),
        refresh_token: refreshToken.trim() || null,
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
        is_active: true,
        config: buildConfig(selectedType, channelId.trim(), purpose),
      };

      const { data, error } = await supabase
        .from("channels")
        .insert(payload)
        .select("*")
        .single();

      if (error) throw error;

      onChannelsChange([data as Channel, ...channels]);
      resetForm();
      toast.success("Channel connected.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to add channel.");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteChannel = async (channelIdToDelete: string) => {
    try {
      const { error } = await supabase
        .from("channels")
        .delete()
        .eq("id", channelIdToDelete);

      if (error) throw error;

      onChannelsChange(channels.filter((channel) => channel.id !== channelIdToDelete));
      toast.success("Channel removed.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to remove channel.");
    }
  };

  const handleToggleActive = async (channel: Channel) => {
    const nextState = !(channel.is_active ?? true);
    try {
      const { error } = await supabase
        .from("channels")
        .update({ is_active: nextState })
        .eq("id", channel.id);

      if (error) throw error;

      onChannelsChange(
        channels.map((item) =>
          item.id === channel.id ? { ...item, is_active: nextState } : item
        )
      );

      toast.success(nextState ? "Channel enabled." : "Channel disabled.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to update channel.");
    }
  };

  return (
    <div className="space-y-4">
      <Alert>
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Connect publishing channels</AlertTitle>
        <AlertDescription className="space-y-2 text-sm">
          <p>Configure Telegram, Facebook, Instagram, X, and LinkedIn credentials here.</p>
          <p>Auto-publishing will use active channels matching each scheduled post platform.</p>
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Add Channel</CardTitle>
          <CardDescription>
            {selectedPlatform.helper}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="channel-type">Platform</Label>
              <Select
                value={selectedType}
                onValueChange={(value) => {
                  const nextType = value as ChannelType;
                  setSelectedType(nextType);
                  setPurpose(nextType === "telegram" ? "both" : "publishing");
                }}
              >
                <SelectTrigger id="channel-type">
                  <SelectValue placeholder="Select a platform" />
                </SelectTrigger>
                <SelectContent>
                  {PLATFORMS.map((platform) => (
                    <SelectItem key={platform.value} value={platform.value}>
                      {platform.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="channel-name">Display name (optional)</Label>
              <Input
                id="channel-name"
                placeholder={`${selectedPlatform.label} Main Channel`}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="channel-target">
                {selectedPlatform.targetLabel}
                {selectedPlatform.targetRequired ? " *" : ""}
              </Label>
              <Input
                id="channel-target"
                placeholder={selectedPlatform.targetPlaceholder}
                value={channelId}
                onChange={(event) => setChannelId(event.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="channel-token">{selectedPlatform.tokenLabel} *</Label>
              <Input
                id="channel-token"
                type="password"
                placeholder={selectedPlatform.tokenPlaceholder}
                value={accessToken}
                onChange={(event) => setAccessToken(event.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="channel-purpose">Usage</Label>
            <Select value={purpose} onValueChange={(value) => setPurpose(value as ChannelPurpose)}>
              <SelectTrigger id="channel-purpose">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="publishing">Publication — publie les posts approuvés</SelectItem>
                {selectedType === "telegram" && (
                  <>
                    <SelectItem value="validation">Validation — reçoit les posts à valider</SelectItem>
                    <SelectItem value="both">Les deux — validation et publication</SelectItem>
                  </>
                )}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Les canaux de validation (Telegram) reçoivent chaque texte le jour de sa
              publication avec les boutons Valider/Refuser. Les canaux de publication
              diffusent les posts approuvés.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="channel-refresh-token">Refresh token (optional)</Label>
              <Input
                id="channel-refresh-token"
                type="password"
                placeholder="Optional"
                value={refreshToken}
                onChange={(event) => setRefreshToken(event.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="channel-expires-at">Expires at (optional)</Label>
              <Input
                id="channel-expires-at"
                type="datetime-local"
                value={expiresAt}
                onChange={(event) => setExpiresAt(event.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedType === "facebook" && (
              <Button
                type="button"
                onClick={handleConnectFacebook}
                disabled={loading}
                className="bg-[#1877F2] hover:bg-[#166fe0]"
              >
                <Share2 className="mr-1 h-4 w-4" />
                {loading ? "Connecting..." : "Connect Facebook"}
              </Button>
            )}
            {selectedType === "tiktok" && (
              <Button
                type="button"
                onClick={handleConnectTikTok}
                disabled={loading}
                className="bg-black text-white hover:bg-neutral-800"
              >
                <Share2 className="mr-1 h-4 w-4" />
                {loading ? "Connecting..." : "Connect TikTok"}
              </Button>
            )}
            {selectedType === "linkedin" && (
              <Button
                type="button"
                onClick={handleConnectLinkedIn}
                disabled={loading}
                className="bg-[#0A66C2] hover:bg-[#004182] text-white"
              >
                <Share2 className="mr-1 h-4 w-4" />
                {loading ? "Connecting..." : "Connect LinkedIn"}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={handleTestConnection}
              disabled={testing}
            >
              {testing ? "Testing..." : "Test Connection"}
            </Button>
            <Button
              type="button"
              onClick={handleAddChannel}
              disabled={loading}
            >
              <Plus className="mr-1 h-4 w-4" />
              {loading ? "Adding..." : "Add Channel"}
            </Button>
            <a
              href={selectedPlatform.docsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
            >
              Open API docs
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </CardContent>
      </Card>

      {channels.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Connected Channels</CardTitle>
            <CardDescription>
              {channels.length} channel(s) configured
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {channels.map((channel) => {
              const typeLabel =
                PLATFORM_LABELS[channel.type.toLowerCase()] || channel.type;
              const active = channel.is_active ?? true;
              const token = channel.access_token || channel.token;

              return (
                <div
                  key={channel.id}
                  className="flex flex-col gap-3 rounded-lg border p-3 md:flex-row md:items-center md:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium">
                        {channel.name || `${typeLabel} Channel`}
                      </p>
                      <Badge variant={active ? "default" : "secondary"}>
                        {active ? "active" : "inactive"}
                      </Badge>
                      <Badge variant="outline">
                        {PURPOSE_LABELS[
                          String(
                            (channel.config as Record<string, unknown> | null)?.purpose || "both"
                          )
                        ] || PURPOSE_LABELS.both}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Platform: {typeLabel}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Target: {channel.channel_id || "not set"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Token: {maskSecret(token)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {active ? (
                      <CheckCircle2 className="h-4 w-4 text-green-500" />
                    ) : (
                      <AlertCircle className="h-4 w-4 text-amber-500" />
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => handleToggleActive(channel)}
                    >
                      {active ? "Disable" : "Enable"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDeleteChannel(channel.id)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
