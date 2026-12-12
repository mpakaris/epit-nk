-- Migration 209: uploaded_quotes — R2 storage, file format, structured items

ALTER TABLE public.uploaded_quotes
  ADD COLUMN IF NOT EXISTS r2_key         TEXT,
  ADD COLUMN IF NOT EXISTS file_format    TEXT,
  -- values: 'pdf_digital' | 'pdf_scanned' | 'docx' | 'image'
  ADD COLUMN IF NOT EXISTS structured_items JSONB;
  -- [{original_text, normalized_text, section, quantity, unit, unit_price, total_price}]
