-- Migration 222: the invoices bucket let every signed-in user list, read and upload any file.
-- Limit that to the caller's own folder (<user id>/...). The superadmin also uploads into the
-- impersonated user's folder. The app shows files by public URL, which these policies do not
-- affect: making the bucket private is a separate step that needs signed URLs.

-- authenticated must keep EXECUTE on is_superadmin(), or every upload fails.
BEGIN;

DROP POLICY IF EXISTS "Storage: Authenticated users can upload invoices" ON storage.objects;
CREATE POLICY "Storage: Authenticated users can upload invoices"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'invoices'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_superadmin())
  );

DROP POLICY IF EXISTS "Storage: Anyone can read invoice images" ON storage.objects;
CREATE POLICY "Storage: Anyone can read invoice images"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'invoices'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_superadmin())
  );

-- 15 MB, photos and PDFs only. No SVG: the bucket is public.
UPDATE storage.buckets
SET file_size_limit = 15728640,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif', 'image/avif', 'application/pdf']
WHERE id = 'invoices';

COMMIT;
