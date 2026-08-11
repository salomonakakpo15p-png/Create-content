export interface Brand {
  id: string;
  user_id: string;
  name: string;
  type: "personal" | "company" | "creator";
  description: string | null;
  tone: string | null;
  tones?: string[] | null;
  niches: string[];
  audience: string | null;
  platforms: string[];
  social_links: { platform: string; url: string }[];
  logo_url: string | null;
  created_at: string;
}

export interface Post {
  id: string;
  brand_id: string;
  niche: string | null;
  content: string;
  status: "draft" | "pending" | "approved" | "published" | "rejected";
  metadata: Record<string, unknown>;
  created_at: string;
  published_at: string | null;
  brands?: Brand;
}

export interface Channel {
  id: string;
  brand_id: string;
  type: string;
  token: string | null;
  access_token: string | null;
  refresh_token: string | null;
  channel_id: string | null;
  name: string | null;
  expires_at: string | null;
  is_active: boolean;
  config: Record<string, unknown> | null;
  created_at: string;
  updated_at?: string;
}
