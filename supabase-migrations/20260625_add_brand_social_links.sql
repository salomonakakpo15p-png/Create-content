-- Add brand social links support for existing projects
ALTER TABLE brands
ADD COLUMN IF NOT EXISTS social_links JSONB DEFAULT '[]'::jsonb;
