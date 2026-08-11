-- Expand channels schema for multi-platform publishing credentials/config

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

ALTER TABLE channels
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

UPDATE channels
SET access_token = token
WHERE access_token IS NULL
  AND token IS NOT NULL;

UPDATE channels
SET config = '{}'::jsonb
WHERE config IS NULL;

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
END $$;

ALTER TABLE channels
ADD CONSTRAINT channels_type_check
CHECK (type IN ('telegram', 'linkedin', 'twitter', 'x', 'facebook', 'instagram'));

CREATE INDEX IF NOT EXISTS idx_channels_brand_type ON channels(brand_id, type);
CREATE INDEX IF NOT EXISTS idx_channels_active ON channels(is_active);
