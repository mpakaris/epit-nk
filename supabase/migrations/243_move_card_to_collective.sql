-- Migration 243: a document handed to a team takes its whole project card along
-- (pre-check, survey, offer, project). Never the other way. One transaction.
CREATE OR REPLACE FUNCTION public.move_card_to_collective(
  p_table TEXT, p_doc UUID, p_from UUID, p_to UUID, p_collective UUID, p_request UUID DEFAULT NULL
) RETURNS INTEGER LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  t       TEXT;
  v_old   UUID;
  v_new   UUID;
  v_found BOOLEAN;
  v_n     INTEGER;
  v_moved INTEGER := 0;
BEGIN
  IF p_table NOT IN ('surveys', 'quotes', 'projects') THEN RAISE EXCEPTION 'not_movable'; END IF;

  -- Accepting a request: it must still be waiting, and is answered in this same transaction
  IF p_request IS NOT NULL THEN
    UPDATE transfer_requests SET status = 'accepted', resolved_at = now(), resolved_by = p_to
    WHERE id = p_request AND status = 'pending' AND document_id = p_doc
      AND from_user_id = p_from AND collective_id = p_collective;
    IF NOT FOUND THEN RAISE EXCEPTION 'request_gone'; END IF;
  END IF;

  -- The card is locked before its documents, so two moves of one card wait for each other
  EXECUTE format('SELECT job_id FROM public.%I WHERE id = $1', p_table) INTO v_old USING p_doc;
  IF v_old IS NOT NULL THEN PERFORM 1 FROM jobs WHERE id = v_old FOR UPDATE; END IF;

  -- The document must still be the sender's personal one, on that card
  EXECUTE format('SELECT TRUE FROM public.%I WHERE id = $1 AND owner_id = $2 AND collective_id IS NULL
                  AND deleted_at IS NULL AND job_id IS NOT DISTINCT FROM $3 FOR UPDATE', p_table)
    INTO v_found USING p_doc, p_from, v_old;
  IF v_found IS NOT TRUE THEN RAISE EXCEPTION 'not_movable'; END IF;

  IF v_old IS NULL THEN
    EXECUTE format('UPDATE public.%I SET collective_id = $1, owner_id = $2, locked_reason = NULL, locked_at = NULL
                    WHERE id = $3 AND NOT is_seed AND NOT is_read_only', p_table)
      USING p_collective, p_to, p_doc;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    IF v_n = 0 THEN RAISE EXCEPTION 'not_movable'; END IF;
    RETURN 1;
  END IF;

  -- Sample and downgrade-locked documents stay personal, and so does their card
  FOREACH t IN ARRAY ARRAY['surveys', 'quotes', 'projects'] LOOP
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM public.%I WHERE job_id = $1 AND owner_id = $2
                    AND collective_id IS NULL AND deleted_at IS NULL AND (is_seed OR is_read_only))', t)
      INTO v_found USING v_old, p_from;
    IF v_found THEN RAISE EXCEPTION 'not_movable'; END IF;
  END LOOP;

  INSERT INTO jobs (owner_id, collective_id, title, created_at, closed_at, client_id, client_locked_at)
  SELECT p_to, p_collective, title, created_at, closed_at, client_id, client_locked_at FROM jobs WHERE id = v_old
  RETURNING id INTO v_new;

  -- job_id changes in the same statement, so set_document_job keeps it
  FOREACH t IN ARRAY ARRAY['pre_checks', 'surveys', 'quotes', 'projects'] LOOP
    EXECUTE format('UPDATE public.%I SET collective_id = $1, owner_id = $2, job_id = $3
                    WHERE job_id = $4 AND owner_id = $5 AND collective_id IS NULL AND deleted_at IS NULL', t)
      USING p_collective, p_to, v_new, v_old, p_from;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_moved := v_moved + v_n;
    IF t <> 'pre_checks' THEN
      EXECUTE format('UPDATE public.%I SET locked_reason = NULL, locked_at = NULL
                      WHERE job_id = $1 AND locked_reason IS NOT NULL', t) USING v_new;
    END IF;
  END LOOP;

  UPDATE jobs j SET deleted_at = now() WHERE j.id = v_old
    AND NOT EXISTS (SELECT 1 FROM pre_checks WHERE job_id = v_old AND deleted_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM surveys    WHERE job_id = v_old AND deleted_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM quotes     WHERE job_id = v_old AND deleted_at IS NULL)
    AND NOT EXISTS (SELECT 1 FROM projects   WHERE job_id = v_old AND deleted_at IS NULL);

  RETURN v_moved;
END $$;

REVOKE ALL ON FUNCTION public.move_card_to_collective(TEXT, UUID, UUID, UUID, UUID, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.move_card_to_collective(TEXT, UUID, UUID, UUID, UUID, UUID) TO service_role;
NOTIFY pgrst, 'reload schema';
