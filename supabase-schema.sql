-- TakaContent AI - Supabase Database Schema
-- Run this in Supabase SQL Editor

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- 1. BRANDS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS brands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'personal' CHECK (type IN ('personal', 'company', 'creator')),
  description TEXT,
  tone TEXT,
  niches JSONB DEFAULT '[]'::jsonb,
  audience TEXT,
  platforms JSONB DEFAULT '[]'::jsonb,
  social_links JSONB DEFAULT '[]'::jsonb,
  logo_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Safe migration for existing projects
ALTER TABLE brands
ADD COLUMN IF NOT EXISTS tones JSONB DEFAULT '[]'::jsonb;

ALTER TABLE brands
ADD COLUMN IF NOT EXISTS social_links JSONB DEFAULT '[]'::jsonb;

ALTER TABLE brands
ADD COLUMN IF NOT EXISTS logo_url TEXT;

-- RLS for brands
ALTER TABLE brands ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own brands"
  ON brands FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own brands"
  ON brands FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own brands"
  ON brands FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own brands"
  ON brands FOR DELETE
  USING (auth.uid() = user_id);

-- Index for brands
CREATE INDEX idx_brands_user_id ON brands(user_id);

-- Storage bucket for brand logos
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'brands',
  'brands',
  true,
  2097152,
  ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml']
)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Users can upload brand logos'
  ) THEN
    CREATE POLICY "Users can upload brand logos"
      ON storage.objects FOR INSERT TO authenticated
      WITH CHECK (
        bucket_id = 'brands'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Anyone can view brand logos'
  ) THEN
    CREATE POLICY "Anyone can view brand logos"
      ON storage.objects FOR SELECT TO public
      USING (bucket_id = 'brands');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Users can update brand logos'
  ) THEN
    CREATE POLICY "Users can update brand logos"
      ON storage.objects FOR UPDATE TO authenticated
      USING (
        bucket_id = 'brands'
        AND (storage.foldername(name))[1] = auth.uid()::text
      )
      WITH CHECK (
        bucket_id = 'brands'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Users can delete brand logos'
  ) THEN
    CREATE POLICY "Users can delete brand logos"
      ON storage.objects FOR DELETE TO authenticated
      USING (
        bucket_id = 'brands'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;
END $$;

-- ============================================
-- 2. POSTS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_id UUID REFERENCES brands(id) ON DELETE CASCADE NOT NULL,
  niche TEXT,
  content TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending', 'approved', 'published', 'rejected')),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  published_at TIMESTAMP WITH TIME ZONE
);

-- RLS for posts
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view posts of their brands"
  ON posts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM brands
      WHERE brands.id = posts.brand_id
      AND brands.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create posts for their brands"
  ON posts FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM brands
      WHERE brands.id = posts.brand_id
      AND brands.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update posts of their brands"
  ON posts FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM brands
      WHERE brands.id = posts.brand_id
      AND brands.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can delete posts of their brands"
  ON posts FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM brands
      WHERE brands.id = posts.brand_id
      AND brands.user_id = auth.uid()
    )
  );

-- Indexes for posts
CREATE INDEX idx_posts_brand_id ON posts(brand_id);
CREATE INDEX idx_posts_status ON posts(status);
CREATE INDEX idx_posts_created_at ON posts(created_at DESC);

-- ============================================
-- 3. CHANNELS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(4335bd59-5757-4cc1-a0fd-7fecfcfd082b),
  brand_id UUID REFERENCES brands(id) ON DELETE CASCADE NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('telegram', 'linkedin', 'twitter', 'x', 'facebook', 'instagram', 'tiktok')),
  name TEXT,
  channel_id TEXT,
  token TEXT,
  access_token TEXT,
  refresh_token TEXT,
  expires_at TIMESTAMP WITH TIME ZONE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  config JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Safe migration for existing projects
ALTER TABLE channels
ADD COLUMN IF NOT EXISTS name TEXT;

ALTER TABLE channels
ADD COLUMN IF NOT EXISTS channel_id TEXT;

ALTER TABLE channels
ADD COLUMN IF NOT EXISTS access_token TEXT;

ALTER TABLE channels
ADD COLUMN IF NOT EXISTS refresh_token TEXT;

ALTER TABLE channels
ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE channels
ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE channels
ADD COLUMN IF NOT EXISTS config JSONB DEFAULT '{}'::jsonb;

UPDATE channels
SET access_token = token
WHERE access_token IS NULL
  AND token IS NOT NULL;

DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  SELECT c.conname
  INTO constraint_name
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'public'
    AND t.relname = 'channels'
    AND c.contype = 'c'
    AND pg_get_constraintdef(c.oid) LIKE '%type IN (%'
  LIMIT 1;

  IF constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE channels DROP CONSTRAINT %I', constraint_name);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c2
    JOIN pg_class t2 ON t2.oid = c2.conrelid
    JOIN pg_namespace n2 ON n2.oid = t2.relnamespace
    WHERE n2.nspname = 'public'
      AND t2.relname = 'channels'
      AND c2.conname = 'channels_type_check'
  ) THEN
    ALTER TABLE channels
    ADD CONSTRAINT channels_type_check
    CHECK (type IN ('telegram', 'linkedin', 'twitter', 'x', 'facebook', 'instagram'));
  END IF;
END $$;

-- RLS for channels
ALTER TABLE channels ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view channels of their brands"
  ON channels FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM brands
      WHERE brands.id = channels.brand_id
      AND brands.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create channels for their brands"
  ON channels FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM brands
      WHERE brands.id = channels.brand_id
      AND brands.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update channels of their brands"
  ON channels FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM brands
      WHERE brands.id = channels.brand_id
      AND brands.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can delete channels of their brands"
  ON channels FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM brands
      WHERE brands.id = channels.brand_id
      AND brands.user_id = auth.uid()
    )
  );

-- Index for channels
CREATE INDEX idx_channels_brand_id ON channels(brand_id);
CREATE INDEX idx_channels_brand_type ON channels(brand_id, type);
CREATE INDEX idx_channels_active ON channels(is_active);

-- ============================================
-- 4. SOURCES TABLE (Content Curation)
-- ============================================
CREATE TABLE IF NOT EXISTS sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('youtube', 'twitter', 'linkedin', 'rss', 'blog', 'website', 'reddit', 'newsletter')),
  category TEXT NOT NULL DEFAULT 'general' CHECK (category IN ('general', 'tech', 'ai', 'business', 'marketing', 'design', 'devtools', 'startup')),
  is_active BOOLEAN DEFAULT true,
  is_personal BOOLEAN DEFAULT false,
  last_fetched_at TIMESTAMP WITH TIME ZONE,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- RLS for sources
ALTER TABLE sources ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own sources"
  ON sources FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own sources"
  ON sources FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own sources"
  ON sources FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own sources"
  ON sources FOR DELETE
  USING (auth.uid() = user_id);

-- Index for sources
CREATE INDEX idx_sources_user_id ON sources(user_id);
CREATE INDEX idx_sources_category ON sources(category);

-- ============================================
-- 5. ANALYTICS TABLE (optional, for future)
-- ============================================
CREATE TABLE IF NOT EXISTS analytics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID REFERENCES posts(id) ON DELETE CASCADE NOT NULL,
  platform TEXT NOT NULL,
  views INT DEFAULT 0,
  likes INT DEFAULT 0,
  comments INT DEFAULT 0,
  shares INT DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- RLS for analytics
ALTER TABLE analytics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view analytics of their posts"
  ON analytics FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM posts
      JOIN brands ON brands.id = posts.brand_id
      WHERE posts.id = analytics.post_id
      AND brands.user_id = auth.uid()
    )
  );

-- Index for analytics
CREATE INDEX idx_analytics_post_id ON analytics(post_id);

-- ============================================
-- 6. CREDITS TABLE (Token/Credit System)
-- ============================================
CREATE TABLE IF NOT EXISTS credits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  balance BIGINT DEFAULT 0,
  total_purchased BIGINT DEFAULT 0,
  total_used BIGINT DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- RLS for credits
ALTER TABLE credits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own credits"
  ON credits FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own credits"
  ON credits FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own credits"
  ON credits FOR UPDATE
  USING (auth.uid() = user_id);

-- Index for credits
CREATE INDEX idx_credits_user_id ON credits(user_id);

-- ============================================
-- 7. CREDIT TRANSACTIONS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS credit_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  amount BIGINT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('purchase', 'usage', 'refund', 'bonus')),
  description TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- RLS for credit_transactions
ALTER TABLE credit_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own transactions"
  ON credit_transactions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own transactions"
  ON credit_transactions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Index for credit_transactions
CREATE INDEX idx_credit_transactions_user_id ON credit_transactions(user_id);
CREATE INDEX idx_credit_transactions_created_at ON credit_transactions(created_at DESC);

-- ============================================
-- 8. API PROVIDERS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS api_providers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  base_url TEXT NOT NULL,
  api_key TEXT,
  wire_api TEXT NOT NULL DEFAULT 'responses' CHECK (wire_api IN ('responses', 'chat_completions')),
  is_active BOOLEAN DEFAULT true,
  priority INT DEFAULT 1,
  models JSONB DEFAULT '[]'::jsonb,
  config JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- RLS for api_providers (admin only)
ALTER TABLE api_providers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin can manage providers"
  ON api_providers FOR ALL
  USING (true);

-- Insert default Imole provider
INSERT INTO api_providers (name, base_url, wire_api, priority, models, config) VALUES
  ('Imole', 'https://api.imole.app/v1', 'responses', 1,
   '["gpt-5.4", "gpt-5.4-mini", "gpt-5.5", "gpt-5.4-pro"]'::jsonb,
   '{"description": "Primary provider - GPT models via Imole"}'::jsonb);

-- Index for api_providers
CREATE INDEX idx_api_providers_priority ON api_providers(priority);

-- ============================================
-- 9. USER MODEL PREFERENCES TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS user_model_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  preferred_provider TEXT DEFAULT 'Imole',
  preferred_model TEXT DEFAULT 'gpt-5.4',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- RLS for user_model_preferences
ALTER TABLE user_model_preferences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own preferences"
  ON user_model_preferences FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own preferences"
  ON user_model_preferences FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own preferences"
  ON user_model_preferences FOR UPDATE
  USING (auth.uid() = user_id);

-- Index for user_model_preferences
CREATE INDEX idx_user_model_preferences_user_id ON user_model_preferences(user_id);

-- ============================================
-- 11. SCHEDULED POSTS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS scheduled_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  brand_id UUID REFERENCES brands(id) ON DELETE CASCADE NOT NULL,
  content TEXT NOT NULL,
  niche TEXT,
  tone TEXT,
  platform TEXT NOT NULL,
  scheduled_at TIMESTAMP WITH TIME ZONE NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_approval', 'approved', 'scheduled', 'publishing', 'published', 'failed', 'cancelled')),
  metadata JSONB DEFAULT '{}'::jsonb,
  last_analyzed_at TIMESTAMP WITH TIME ZONE,
  analysis_result JSONB DEFAULT '{}'::jsonb,
  notification_sent BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- RLS for scheduled_posts
ALTER TABLE scheduled_posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own scheduled posts"
  ON scheduled_posts FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own scheduled posts"
  ON scheduled_posts FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own scheduled posts"
  ON scheduled_posts FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own scheduled posts"
  ON scheduled_posts FOR DELETE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own scheduled posts"
  ON scheduled_posts FOR UPDATE
  WITH CHECK (auth.uid() = user_id);

-- Indexes for scheduled_posts
CREATE INDEX idx_scheduled_posts_user_id ON scheduled_posts(user_id);
CREATE INDEX idx_scheduled_posts_brand_id ON scheduled_posts(brand_id);
CREATE INDEX idx_scheduled_posts_scheduled_at ON scheduled_posts(scheduled_at);
CREATE INDEX idx_scheduled_posts_status ON scheduled_posts(status);

-- ============================================
-- 12. POST TEMPLATES TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS post_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  brand_id UUID REFERENCES brands(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  content_template TEXT NOT NULL,
  niche TEXT,
  tone TEXT,
  platforms JSONB DEFAULT '[]'::jsonb,
  variables JSONB DEFAULT '{}'::jsonb,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- RLS for post_templates
ALTER TABLE post_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own templates"
  ON post_templates FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own templates"
  ON post_templates FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own templates"
  ON post_templates FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own templates"
  ON post_templates FOR DELETE
  USING (auth.uid() = user_id);

-- Index for post_templates
CREATE INDEX idx_post_templates_user_id ON post_templates(user_id);
CREATE INDEX idx_post_templates_brand_id ON post_templates(brand_id);

-- ============================================
-- 13. NOTIFICATIONS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('approval_required', 'post_published', 'analysis_complete', 'system')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  data JSONB DEFAULT '{}'::jsonb,
  is_read BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- RLS for notifications
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own notifications"
  ON notifications FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own notifications"
  ON notifications FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own notifications"
  ON notifications FOR UPDATE
  USING (auth.uid() = user_id);

-- Index for notifications
CREATE INDEX idx_notifications_user_id ON notifications(user_id);
CREATE INDEX idx_notifications_is_read ON notifications(is_read);
CREATE INDEX idx_notifications_created_at ON notifications(created_at DESC);

-- ============================================
-- 14. UPDATED_AT TRIGGER
-- ============================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_brands_updated_at
  BEFORE UPDATE ON brands
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_posts_updated_at
  BEFORE UPDATE ON posts
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_channels_updated_at
  BEFORE UPDATE ON channels
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
