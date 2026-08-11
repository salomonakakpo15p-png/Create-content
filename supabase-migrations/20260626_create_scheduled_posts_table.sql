-- Ensure scheduled_posts exists on older projects

CREATE TABLE IF NOT EXISTS public.scheduled_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  brand_id UUID REFERENCES public.brands(id) ON DELETE CASCADE NOT NULL,
  content TEXT NOT NULL,
  niche TEXT,
  tone TEXT,
  platform TEXT NOT NULL,
  scheduled_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (
    status IN (
      'draft',
      'pending_approval',
      'approved',
      'scheduled',
      'publishing',
      'published',
      'failed',
      'cancelled'
    )
  ),
  metadata JSONB DEFAULT '{}'::jsonb,
  last_analyzed_at TIMESTAMPTZ,
  analysis_result JSONB DEFAULT '{}'::jsonb,
  notification_sent BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.scheduled_posts
ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.scheduled_posts
ADD COLUMN IF NOT EXISTS brand_id UUID REFERENCES public.brands(id) ON DELETE CASCADE;

ALTER TABLE public.scheduled_posts
ADD COLUMN IF NOT EXISTS content TEXT;

ALTER TABLE public.scheduled_posts
ADD COLUMN IF NOT EXISTS niche TEXT;

ALTER TABLE public.scheduled_posts
ADD COLUMN IF NOT EXISTS tone TEXT;

ALTER TABLE public.scheduled_posts
ADD COLUMN IF NOT EXISTS platform TEXT;

ALTER TABLE public.scheduled_posts
ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ;

ALTER TABLE public.scheduled_posts
ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'draft';

ALTER TABLE public.scheduled_posts
ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb;

ALTER TABLE public.scheduled_posts
ADD COLUMN IF NOT EXISTS last_analyzed_at TIMESTAMPTZ;

ALTER TABLE public.scheduled_posts
ADD COLUMN IF NOT EXISTS analysis_result JSONB DEFAULT '{}'::jsonb;

ALTER TABLE public.scheduled_posts
ADD COLUMN IF NOT EXISTS notification_sent BOOLEAN DEFAULT false;

ALTER TABLE public.scheduled_posts
ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.scheduled_posts
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

UPDATE public.scheduled_posts
SET metadata = '{}'::jsonb
WHERE metadata IS NULL;

UPDATE public.scheduled_posts
SET analysis_result = '{}'::jsonb
WHERE analysis_result IS NULL;

ALTER TABLE public.scheduled_posts
ALTER COLUMN user_id SET NOT NULL;

ALTER TABLE public.scheduled_posts
ALTER COLUMN brand_id SET NOT NULL;

ALTER TABLE public.scheduled_posts
ALTER COLUMN content SET NOT NULL;

ALTER TABLE public.scheduled_posts
ALTER COLUMN platform SET NOT NULL;

ALTER TABLE public.scheduled_posts
ALTER COLUMN scheduled_at SET NOT NULL;

ALTER TABLE public.scheduled_posts
ALTER COLUMN status SET DEFAULT 'draft';

ALTER TABLE public.scheduled_posts
ALTER COLUMN status SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'scheduled_posts_status_check'
  ) THEN
    ALTER TABLE public.scheduled_posts
      ADD CONSTRAINT scheduled_posts_status_check
      CHECK (
        status IN (
          'draft',
          'pending_approval',
          'approved',
          'scheduled',
          'publishing',
          'published',
          'failed',
          'cancelled'
        )
      );
  END IF;
END $$;

ALTER TABLE public.scheduled_posts ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'scheduled_posts'
      AND policyname = 'Users can view their own scheduled posts'
  ) THEN
    CREATE POLICY "Users can view their own scheduled posts"
      ON public.scheduled_posts FOR SELECT
      USING (auth.uid() = user_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'scheduled_posts'
      AND policyname = 'Users can create their own scheduled posts'
  ) THEN
    CREATE POLICY "Users can create their own scheduled posts"
      ON public.scheduled_posts FOR INSERT
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'scheduled_posts'
      AND policyname = 'Users can update their own scheduled posts'
  ) THEN
    CREATE POLICY "Users can update their own scheduled posts"
      ON public.scheduled_posts FOR UPDATE
      USING (auth.uid() = user_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'scheduled_posts'
      AND policyname = 'Users can delete their own scheduled posts'
  ) THEN
    CREATE POLICY "Users can delete their own scheduled posts"
      ON public.scheduled_posts FOR DELETE
      USING (auth.uid() = user_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_scheduled_posts_user_id ON public.scheduled_posts(user_id);
CREATE INDEX IF NOT EXISTS idx_scheduled_posts_brand_id ON public.scheduled_posts(brand_id);
CREATE INDEX IF NOT EXISTS idx_scheduled_posts_scheduled_at ON public.scheduled_posts(scheduled_at);
CREATE INDEX IF NOT EXISTS idx_scheduled_posts_status ON public.scheduled_posts(status);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ language 'plpgsql';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger
    WHERE tgname = 'update_scheduled_posts_updated_at'
  ) THEN
    CREATE TRIGGER update_scheduled_posts_updated_at
      BEFORE UPDATE ON public.scheduled_posts
      FOR EACH ROW
      EXECUTE FUNCTION public.update_updated_at_column();
  END IF;
END $$;
