-- Synchronise la table channels avec le schema de reference (supabase-schema.sql).
-- Constat du 12/07/2026 : l'instance ne possede que
-- (id, brand_id, type, token, config, created_at, updated_at) alors que le
-- formulaire de connexion de canal (src/components/channel-connector.tsx)
-- insere aussi name, channel_id, access_token, refresh_token, expires_at,
-- is_active -> l'ajout d'un canal via le dashboard echoue avec PGRST204.
-- Migration idempotente : peut etre rejouee sans risque.

ALTER TABLE channels ADD COLUMN IF NOT EXISTS name TEXT;
ALTER TABLE channels ADD COLUMN IF NOT EXISTS channel_id TEXT;
ALTER TABLE channels ADD COLUMN IF NOT EXISTS access_token TEXT;
ALTER TABLE channels ADD COLUMN IF NOT EXISTS refresh_token TEXT;
ALTER TABLE channels ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE channels ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

-- Recharge le cache de schema PostgREST pour prise en compte immediate.
NOTIFY pgrst, 'reload schema';
