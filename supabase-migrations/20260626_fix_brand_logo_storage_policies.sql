-- Normalize storage bucket + policies for brand logo uploads
-- This migration removes conflicting legacy policies and recreates one canonical set.

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'brands',
  'brands',
  true,
  2097152,
  ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Authenticated users can upload brand logos'
  ) THEN
    DROP POLICY "Authenticated users can upload brand logos" ON storage.objects;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Users can upload brand logos'
  ) THEN
    DROP POLICY "Users can upload brand logos" ON storage.objects;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Users can update brand logos'
  ) THEN
    DROP POLICY "Users can update brand logos" ON storage.objects;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Users can delete brand logos'
  ) THEN
    DROP POLICY "Users can delete brand logos" ON storage.objects;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Anyone can view brand logos'
  ) THEN
    DROP POLICY "Anyone can view brand logos" ON storage.objects;
  END IF;
END $$;

CREATE POLICY "Users can upload brand logos"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'brands'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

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

CREATE POLICY "Users can delete brand logos"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'brands'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "Anyone can view brand logos"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'brands');
