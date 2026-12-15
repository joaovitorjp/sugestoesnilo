ALTER TABLE public.round_branch_links ADD COLUMN closed_at timestamptz;
COMMENT ON COLUMN public.round_branch_links.closed_at IS 'Individual branch closure; null accepts submissions while the parent round is open.';
DO $migration$
DECLARE definition text;
BEGIN
  SELECT pg_get_functiondef('public.get_branch_form(text)'::regprocedure) INTO definition;
  IF position('''branchLinkId'', v_link.id,' IN definition) = 0 THEN RAISE EXCEPTION 'Unexpected get_branch_form definition'; END IF;
  definition := replace(definition, '''branchLinkId'', v_link.id,', '''branchLinkId'', v_link.id, ''branchClosedAt'', v_link.closed_at,');
  EXECUTE definition;
  SELECT pg_get_functiondef('public.submit_branch_form(text,text,jsonb,jsonb)'::regprocedure) INTO definition;
  IF position('IF NOT public.valid_branch_signature(p_signature)' IN definition) = 0 THEN RAISE EXCEPTION 'Unexpected submit_branch_form definition'; END IF;
  definition := replace(definition, 'IF NOT public.valid_branch_signature(p_signature)', 'IF v_link.closed_at IS NOT NULL THEN RAISE EXCEPTION ''Esta sugestão foi encerrada pelo comprador para esta loja.''; END IF; IF NOT public.valid_branch_signature(p_signature)');
  EXECUTE definition;
END $migration$;