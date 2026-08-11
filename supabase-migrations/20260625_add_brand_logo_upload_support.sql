-- Add logo support to brands and ensure storage bucket/policies exist

ALTER TABLE public.brands
ADD COLUMN IF NOT EXISTS logo_url TEXT;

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
