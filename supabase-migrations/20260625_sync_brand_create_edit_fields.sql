-- Backfill migration for brands create/edit form fields on older databases

ALTER TABLE public.brands
ADD COLUMN IF NOT EXISTS description TEXT;

ALTER TABLE public.brands
ADD COLUMN IF NOT EXISTS tone TEXT;

ALTER TABLE public.brands
ADD COLUMN IF NOT EXISTS tones JSONB DEFAULT '[]'::jsonb;

ALTER TABLE public.brands
ADD COLUMN IF NOT EXISTS niches JSONB DEFAULT '[]'::jsonb;

ALTER TABLE public.brands
ADD COLUMN IF NOT EXISTS audience TEXT;

ALTER TABLE public.brands
ADD COLUMN IF NOT EXISTS platforms JSONB DEFAULT '[]'::jsonb;

ALTER TABLE public.brands
ADD COLUMN IF NOT EXISTS social_links JSONB DEFAULT '[]'::jsonb;

ALTER TABLE public.brands
ADD COLUMN IF NOT EXISTS logo_url TEXT;

ALTER TABLE public.brands
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

UPDATE public.brands SET tones = '[]'::jsonb WHERE tones IS NULL;
UPDATE public.brands SET niches = '[]'::jsonb WHERE niches IS NULL;
UPDATE public.brands SET platforms = '[]'::jsonb WHERE platforms IS NULL;
UPDATE public.brands SET social_links = '[]'::jsonb WHERE social_links IS NULL;
