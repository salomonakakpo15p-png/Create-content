-- Add brand tones support (multi-select)
ALTER TABLE brands
ADD COLUMN IF NOT EXISTS tones JSONB DEFAULT '[]'::jsonb;
