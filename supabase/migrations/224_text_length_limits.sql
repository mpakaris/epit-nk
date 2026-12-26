-- Migration 224: length limits on user-written text.
-- A trigger, not CHECK constraints: it looks only at new or changed values, so an old row
-- that is already too long can still be updated, soft-deleted or locked. No data is changed.
-- Safe to run before or after the code, and safe to run twice.
--
-- TO UNDO one table: DROP TRIGGER text_limits ON public.<table>;

CREATE OR REPLACE FUNCTION public.enforce_text_limits() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  new_row jsonb := to_jsonb(NEW);
  old_row jsonb := CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE '{}'::jsonb END;
  rule text;
  col  text;
  max_len int;
BEGIN
  FOREACH rule IN ARRAY TG_ARGV LOOP
    col     := split_part(rule, ':', 1);
    max_len := split_part(rule, ':', 2)::int;
    IF length(new_row ->> col) > max_len AND (new_row -> col) IS DISTINCT FROM (old_row -> col) THEN
      RAISE EXCEPTION 'A szöveg túl hosszú (%: legfeljebb % karakter).', col, max_len
        USING ERRCODE = 'check_violation';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  -- table, then column:limit pairs. jsonb columns are measured as text.
  rules text[] := ARRAY[
    'appointments|title:300',
    'catalogue_items|name:300 unit:30 notes:10000 materials:100000',
    'client_reviews|review_text:5000 display_name:300',
    'clients|name:300 address:500 phone:100 email:320 company_name:300 tax_number:50 notes:10000',
    'collectives|name:300',
    'diary_entries|title:300 body:20000 work_type:300 internal_note:10000 client_note:10000 author_name:300',
    'diary_share_tokens|label:300',
    'ideas|idea:10000 author_name:300',
    'invoice_section_splits|note:2000',
    'invoices|description:5000 category:100 unit:30 invoice_number:100 ai_line_items:200000',
    'labour_entries|description:5000 labour_type:300 unit:30',
    'messages|body:10000',
    'payment_plan_items|label:300 milestone_name:300 note:5000',
    'pre_checks|title:300 contact_name:300 contact_email:320 contact_phone:100 client_note:10000 questions:100000 answers:200000 voice_notes:200000',
    'profiles|display_name:300 first_name:200 last_name:200 company_name:300 street:300 street_number:50 zip:30 city:200 tax_number:50 phone:100 bank_account:100 bank_name:200 iban:50 bic:20 offer_terms_text:20000 payment_method:500',
    'project_rooms|name:300 description:10000 work_types:5000',
    'projects|name:300 description:10000 locked_reason:2000',
    'quote_client_comments|comment:5000 client_name:300 client_email:320',
    'quote_drawings|svg_data:5000000',
    'quote_entries|work_description:5000 notes:5000 unit:30 pricing_product_name:500',
    'quote_sections|name:300 description:10000',
    'quotes|title:300 location:500 work_type:300 description:20000 offer_number:100 offer_terms_text:20000 payment_method:500 locked_reason:2000',
    'survey_drawings|svg_data:5000000',
    'survey_entries|name:300 description:20000 voice_notes:200000',
    'survey_entry_items|description:5000 unit:30 notes:5000 pricing_product_name:500',
    'survey_items|name:300 unit:30 notes:5000',
    'surveys|title:300 location:500 notes:20000 heating_type:300 property_notes:10000 voice_notes:200000',
    'template_entries|name:500 unit:30 qty_formula:200 name_i18n:5000 pricing_product_name:500',
    'templates|name:300 description:5000 trade:100 name_i18n:5000 description_i18n:20000 section_names:5000',
    'user_websites|slug:100 custom_trade:300 theme:20000',
    'website_contact_leads|name:300 email:320 phone:100 message:5000',
    'website_sections|content:100000'
  ];
  r text;
  tbl text;
  args text;
BEGIN
  FOREACH r IN ARRAY rules LOOP
    tbl := split_part(r, '|', 1);
    IF to_regclass('public.' || tbl) IS NULL THEN
      RAISE NOTICE 'skipped, no such table: %', tbl;
      CONTINUE;
    END IF;
    SELECT string_agg(quote_literal(a), ', ') INTO args
      FROM unnest(string_to_array(split_part(r, '|', 2), ' ')) AS a;
    EXECUTE format('DROP TRIGGER IF EXISTS text_limits ON public.%I', tbl);
    EXECUTE format(
      'CREATE TRIGGER text_limits BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.enforce_text_limits(%s)',
      tbl, args);
  END LOOP;
END;
$$;
