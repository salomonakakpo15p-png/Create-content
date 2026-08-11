"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { X, Plus, Globe, Link2, Upload, Loader2 } from "lucide-react";

function XBrandIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12.6.75h2.352L9.812 6.596l6.047 8.654H11.11l-3.73-5.338-4.66 5.338H.367l5.498-6.295L.05.75H4.92l3.377 4.806L12.601.75Zm-.826 13.053h1.304L4.213 2.145H2.814l7.92 11.658Z" />
    </svg>
  );
}

interface NichePillsProps {
  suggestions: string[];
  selected: string[];
  onChange: (niches: string[]) => void;
  customPlaceholder?: string;
}

export function NichePills({
  suggestions,
  selected,
  onChange,
  customPlaceholder = "Ajouter une niche...",
}: NichePillsProps) {
  const [customValue, setCustomValue] = useState("");

  const displayMap: Record<string, string> = {
    "Developpeurs": "Développeurs",
    "Entrepreneurs": "Entrepreneurs",
    "Etudiants": "Étudiants",
    "Professionnels": "Professionnels",
    "Createurs de contenu": "Créateurs de contenu",
    "Marketeurs": "Marketeurs",
    "Designers": "Designers",
    "CEO/Dirigeants": "CEO/Dirigeants",
    "Freelances": "Freelances",
    "PME/TPE": "PME/TPE",
    "Startups": "Startups",
    "Grandes entreprises": "Grandes entreprises",
    "Sante": "Santé",
    "Economie": "Économie",
    "Productivite": "Productivité",
  };

  const getDisplay = (value: string) => displayMap[value] || value;

  const toggle = (niche: string) => {
    onChange(
      selected.includes(niche)
        ? selected.filter((n) => n !== niche)
        : [...selected, niche]
    );
  };

  const addCustom = () => {
    if (customValue.trim() && !selected.includes(customValue.trim())) {
      onChange([...selected, customValue.trim()]);
      setCustomValue("");
    }
  };

  const remove = (niche: string) => {
    onChange(selected.filter((n) => n !== niche));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {suggestions.map((niche) => (
          <Button
            key={niche}
            type="button"
            variant={selected.includes(niche) ? "default" : "outline"}
            size="sm"
            onClick={() => toggle(niche)}
            className="h-8"
          >
            {getDisplay(niche)}
          </Button>
        ))}
      </div>
      <div className="flex gap-2">
        <Input
          placeholder={customPlaceholder}
          value={customValue}
          onChange={(e) => setCustomValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addCustom();
            }
          }}
          className="h-9"
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={addCustom}
          className="h-9 w-9"
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selected.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-3 py-1 text-sm text-primary"
            >
              {getDisplay(item)}
              <button
                type="button"
                onClick={() => remove(item)}
                className="ml-1 rounded-full p-0.5 hover:bg-primary/20"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

const SOCIAL_PLATFORMS = [
  { value: "website", label: "Website", icon: Globe },
  { value: "linkedin", label: "LinkedIn", icon: Link2 },
  { value: "twitter", label: "Twitter/X", icon: XBrandIcon },
  { value: "instagram", label: "Instagram", icon: Link2 },
  { value: "youtube", label: "YouTube", icon: Link2 },
  { value: "tiktok", label: "TikTok", icon: Link2 },
];

interface SocialLink {
  platform: string;
  url: string;
}

interface SocialLinksInputProps {
  links: SocialLink[];
  onChange: (links: SocialLink[]) => void;
}

export function SocialLinksInput({ links, onChange }: SocialLinksInputProps) {
  const [platform, setPlatform] = useState("website");
  const [url, setUrl] = useState("");

  const addLink = () => {
    if (url.trim()) {
      onChange([...links, { platform, url: url.trim() }]);
      setUrl("");
    }
  };

  const removeLink = (index: number) => {
    onChange(links.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[1fr_2fr_auto] gap-2">
        <Select value={platform} onValueChange={setPlatform}>
          <SelectTrigger className="h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SOCIAL_PLATFORMS.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                <span className="flex items-center gap-2">
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          placeholder="https://..."
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addLink();
            }
          }}
          className="h-9"
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={addLink}
          className="h-9 w-9"
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>

      {links.length > 0 && (
        <div className="space-y-2">
          {links.map((link, index) => {
            const platformData = SOCIAL_PLATFORMS.find(
              (item) => item.value === link.platform
            );
            return (
              <div
                key={index}
                className="flex items-center justify-between rounded-lg border px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  {platformData && (
                    <platformData.icon className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
                  )}
                  <span className="text-sm font-medium">
                    {platformData?.label}
                  </span>
                  <span className="truncate text-sm text-muted-foreground">
                    {link.url}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => removeLink(index)}
                  className="h-8 w-8 flex-shrink-0"
                >
                  <X className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const TONE_OPTIONS = [
  { value: "professional", label: "Professional", emoji: "\uD83D\uDCBC" },
  { value: "friendly", label: "Friendly", emoji: "\uD83D\uDE0A" },
  { value: "casual", label: "Casual", emoji: "\uD83D\uDE0E" },
  { value: "humorous", label: "Humorous", emoji: "\uD83D\uDE02" },
  { value: "inspirational", label: "Inspirational", emoji: "\u2728" },
  { value: "educational", label: "Educational", emoji: "\uD83D\uDCDA" },
  { value: "technical", label: "Technical", emoji: "\uD83D\uDD27" },
  { value: "bold", label: "Bold", emoji: "\uD83D\uDD25" },
  { value: "elegant", label: "Elegant", emoji: "\uD83D\uDC8E" },
  { value: "playful", label: "Playful", emoji: "\uD83C\uDFAE" },
  { value: "authoritative", label: "Authoritative", emoji: "\uD83D\uDC51" },
  { value: "empathetic", label: "Empathetic", emoji: "\uD83D\uDC99" },
  { value: "urgent", label: "Urgent", emoji: "\u26A1" },
  { value: "luxury", label: "Luxury", emoji: "\uD83D\uDC8E" },
  { value: "minimalist", label: "Minimalist", emoji: "\uD83E\uDD0D" },
];

interface TonePillsProps {
  selected: string[];
  onChange: (tones: string[]) => void;
}

export function TonePills({ selected, onChange }: TonePillsProps) {
  const toggle = (tone: string) => {
    onChange(
      selected.includes(tone)
        ? selected.filter((item) => item !== tone)
        : [...selected, tone]
    );
  };

  return (
    <div className="flex flex-wrap gap-2">
      {TONE_OPTIONS.map((tone) => (
        <Button
          key={tone.value}
          type="button"
          variant={selected.includes(tone.value) ? "default" : "outline"}
          size="sm"
          onClick={() => toggle(tone.value)}
          className="h-8"
        >
          <span className="mr-1">{tone.emoji}</span>
          {tone.label}
        </Button>
      ))}
    </div>
  );
}

interface ToneSelectorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export function ToneSelector({
  value,
  onChange,
  placeholder = "Selectionnez un ton",
}: ToneSelectorProps) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-10">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {TONE_OPTIONS.map((tone) => (
          <SelectItem key={tone.value} value={tone.value}>
            <span className="flex items-center gap-2">
              <span>{tone.emoji}</span>
              <span>{tone.label}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const PLATFORM_OPTIONS = [
  { value: "telegram", label: "Telegram", icon: "\u2708\uFE0F" },
  { value: "linkedin", label: "LinkedIn", icon: "\uD83D\uDCBC" },
  { value: "twitter", label: "X (Twitter)", icon: "\uD835\uDD4F", useXLogo: true },
  { value: "facebook", label: "Facebook", icon: "\uD83D\uDCD8" },
  { value: "instagram", label: "Instagram", icon: "\uD83D\uDCF7" },
  { value: "tiktok", label: "TikTok", icon: "\uD83C\uDFB5" },
];

interface PlatformPillsProps {
  selected: string[];
  onChange: (platforms: string[]) => void;
}

export function PlatformPills({ selected, onChange }: PlatformPillsProps) {
  const toggle = (platform: string) => {
    onChange(
      selected.includes(platform)
        ? selected.filter((item) => item !== platform)
        : [...selected, platform]
    );
  };

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {PLATFORM_OPTIONS.map((platform) => (
        <Button
          key={platform.value}
          type="button"
          variant={selected.includes(platform.value) ? "default" : "outline"}
          size="sm"
          onClick={() => toggle(platform.value)}
          className="h-9 justify-start gap-2"
        >
          <span className="inline-flex h-4 w-4 items-center justify-center">
            {platform.useXLogo ? <XBrandIcon className="h-3.5 w-3.5" /> : platform.icon}
          </span>
          <span>{platform.label}</span>
        </Button>
      ))}
    </div>
  );
}

interface BrandTypeSelectProps {
  value: string;
  onChange: (value: string) => void;
}

export function BrandTypeSelect({ value, onChange }: BrandTypeSelectProps) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-10">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="personal">Marque personnelle</SelectItem>
        <SelectItem value="company">Entreprise</SelectItem>
        <SelectItem value="creator">Createur / Influenceur</SelectItem>
      </SelectContent>
    </Select>
  );
}

interface LogoUploaderProps {
  value: string;
  onChange: (url: string) => void;
}

async function compressImage(file: File, maxSizeKB = 1024): Promise<File> {
  if (file.size <= maxSizeKB * 1024) return file;
  if (!file.type.startsWith("image/")) return file;

  return new Promise((resolve) => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const img = new Image();

    img.onload = () => {
      let { width, height } = img;
      const maxDimension = 1200;

      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          height = (height / width) * maxDimension;
          width = maxDimension;
        } else {
          width = (width / height) * maxDimension;
          height = maxDimension;
        }
      }

      canvas.width = width;
      canvas.height = height;
      ctx?.drawImage(img, 0, 0, width, height);

      let quality = 0.8;
      let result = canvas.toDataURL("image/jpeg", quality);

      while (result.length > maxSizeKB * 1024 * 1.37 && quality > 0.1) {
        quality -= 0.1;
        result = canvas.toDataURL("image/jpeg", quality);
      }

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }

          resolve(
            new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), {
              type: "image/jpeg",
            })
          );
        },
        "image/jpeg",
        quality
      );
    };

    img.src = URL.createObjectURL(file);
  });
}

export function LogoUploader({ value, onChange }: LogoUploaderProps) {
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState(value || "");

  useEffect(() => {
    setPreview(value || "");
  }, [value]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const compressedFile = await compressImage(file, 1024);
      const formData = new FormData();
      formData.append("file", compressedFile);

      const response = await fetch("/api/upload", {
        method: "POST",
        credentials: "include",
        body: formData,
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          typeof data?.error === "string"
            ? data.error
            : `Echec de l'upload (HTTP ${response.status})`
        );
      }

      if (!data.url) {
        throw new Error("Reponse upload invalide: URL manquante.");
      }

      setPreview(data.url);
      onChange(data.url);
      toast.success("Logo uploade");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Erreur lors de l'upload"
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-4">
        {preview ? (
          <div className="relative h-20 w-20 overflow-hidden rounded-lg border">
            <img
              src={preview}
              alt="Logo"
              className="h-full w-full object-cover"
            />
            <button
              type="button"
              onClick={() => {
                setPreview("");
                onChange("");
              }}
              className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-destructive-foreground"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ) : (
          <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed transition-colors hover:bg-muted">
            {uploading ? (
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            ) : (
              <>
                <Upload className="h-6 w-6 text-muted-foreground" />
                <span className="mt-1 text-[10px] text-muted-foreground">
                  Logo
                </span>
              </>
            )}
            <input
              type="file"
              accept="image/*"
              onChange={handleUpload}
              className="hidden"
              disabled={uploading}
            />
          </label>
        )}
        <div className="text-sm text-muted-foreground">
          <p>Logo de la marque</p>
          <p className="text-xs">PNG, JPG, SVG (max 2MB)</p>
        </div>
      </div>
    </div>
  );
}
