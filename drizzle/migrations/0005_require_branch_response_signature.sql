ALTER TABLE public.round_branch_links ADD COLUMN signature jsonb;

CREATE OR REPLACE FUNCTION public.valid_branch_signature(p_signature jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE v_stroke jsonb; v_point jsonb; v_first jsonb; v_count integer := 0; v_has_ink boolean := false;
BEGIN
  IF jsonb_typeof(p_signature) IS DISTINCT FROM 'object' OR jsonb_typeof(p_signature->'strokes') IS DISTINCT FROM 'array' THEN RETURN false; END IF;
  IF jsonb_array_length(p_signature->'strokes') NOT BETWEEN 1 AND 100 THEN RETURN false; END IF;
  FOR v_stroke IN SELECT value FROM jsonb_array_elements(p_signature->'strokes') LOOP
    IF jsonb_typeof(v_stroke) IS DISTINCT FROM 'array' THEN RETURN false; END IF;
    IF jsonb_array_length(v_stroke) NOT BETWEEN 2 AND 2000 THEN RETURN false; END IF;
    v_first := v_stroke->0;
    FOR v_point IN SELECT value FROM jsonb_array_elements(v_stroke) LOOP
      v_count := v_count + 1;
      IF v_count > 10000 THEN RETURN false; END IF;
      IF jsonb_typeof(v_point->'x') IS DISTINCT FROM 'number' OR jsonb_typeof(v_point->'y') IS DISTINCT FROM 'number' THEN RETURN false; END IF;
      IF (v_point->>'x')::numeric NOT BETWEEN 0 AND 1 OR (v_point->>'y')::numeric NOT BETWEEN 0 AND 1 THEN RETURN false; END IF;
      IF abs((v_point->>'x')::numeric - (v_first->>'x')::numeric) > 0.005 OR abs((v_point->>'y')::numeric - (v_first->>'y')::numeric) > 0.005 THEN v_has_ink := true; END IF;
    END LOOP;
  END LOOP;
  RETURN v_has_ink;
END; $$;
REVOKE ALL ON FUNCTION public.valid_branch_signature(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.valid_branch_signature(jsonb) TO anon, authenticated, service_role;
ALTER TABLE public.round_branch_links ADD CONSTRAINT valid_saved_branch_signature CHECK (signature IS NULL OR public.valid_branch_signature(signature));

CREATE OR REPLACE FUNCTION public.submit_branch_form(p_token text, p_respondent_name text, p_quantities jsonb, p_signature jsonb)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_link public.round_branch_links%ROWTYPE;
  v_round public.suggestion_rounds%ROWTYPE;
  v_entry jsonb; v_item_id uuid; v_quantity integer; v_now timestamptz := now();
BEGIN
  SELECT * INTO v_link FROM public.round_branch_links WHERE token = p_token LIMIT 1 FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Link inválido ou não encontrado.'; END IF;
  SELECT * INTO v_round FROM public.suggestion_rounds WHERE id = v_link.round_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sugestão não encontrada.'; END IF;
  IF v_round.status <> 'open' THEN RAISE EXCEPTION 'Esta sugestão já foi encerrada pelo comprador.'; END IF;
  IF NOT public.valid_branch_signature(p_signature) THEN RAISE EXCEPTION 'Assinatura obrigatória: assine antes de enviar.'; END IF;
  IF char_length(COALESCE(p_respondent_name, '')) > 120 THEN RAISE EXCEPTION 'Nome do responsável muito longo.'; END IF;
  IF jsonb_typeof(p_quantities) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Quantidades inválidas.'; END IF;
  FOR v_entry IN SELECT value FROM jsonb_array_elements(p_quantities) LOOP
    IF (v_entry->>'roundItemId') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' OR (v_entry->>'quantity') !~ '^[0-9]{1,5}$' THEN CONTINUE; END IF;
    v_item_id := (v_entry->>'roundItemId')::uuid;
    v_quantity := (v_entry->>'quantity')::integer;
    IF v_quantity < 0 OR v_quantity > 99999 THEN CONTINUE; END IF;
    INSERT INTO public.round_responses (round_id, round_item_id, branch_link_id, user_id, quantity, updated_at)
    SELECT v_round.id, v_item_id, v_link.id, v_link.user_id, v_quantity, v_now
    WHERE EXISTS (SELECT 1 FROM public.round_items WHERE id = v_item_id AND round_id = v_round.id)
    ON CONFLICT (round_item_id, branch_link_id) DO UPDATE SET quantity = EXCLUDED.quantity, updated_at = EXCLUDED.updated_at;
  END LOOP;
  UPDATE public.round_branch_links SET submitted_at = v_now, respondent_name = COALESCE(p_respondent_name, ''), signature = p_signature WHERE id = v_link.id;
  RETURN jsonb_build_object('ok', true, 'submittedAt', v_now);
END; $$;
REVOKE ALL ON FUNCTION public.submit_branch_form(text, text, jsonb, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_branch_form(text, text, jsonb, jsonb) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.submit_branch_form(p_token text, p_respondent_name text, p_quantities jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
BEGIN RAISE EXCEPTION 'Assinatura obrigatória: atualize a página e assine antes de enviar.'; END; $$;
COMMENT ON FUNCTION public.submit_branch_form(text, text, jsonb) IS 'DEPRECATED: unsigned submissions rejected; use four-argument signed submission.';

CREATE OR REPLACE FUNCTION public.get_branch_form(p_token text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_link public.round_branch_links%ROWTYPE; v_round public.suggestion_rounds%ROWTYPE; v_supplier_name text; v_items jsonb;
BEGIN
  SELECT * INTO v_link FROM public.round_branch_links WHERE token = p_token LIMIT 1;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT * INTO v_round FROM public.suggestion_rounds WHERE id = v_link.round_id;
  SELECT name INTO v_supplier_name FROM public.suppliers WHERE id = v_round.supplier_id;
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', ri.id, 'niloCode', ri.nilo_code, 'supplierCode', ri.supplier_code, 'name', ri.name, 'weight', ri.weight, 'imageUrl', ri.image_url, 'quantity', COALESCE(rr.quantity, 0)) ORDER BY ri.sort_order, ri.created_at), '[]'::jsonb)
  INTO v_items FROM public.round_items ri LEFT JOIN public.round_responses rr ON rr.round_item_id = ri.id AND rr.branch_link_id = v_link.id WHERE ri.round_id = v_round.id;
  RETURN jsonb_build_object('branchLinkId', v_link.id, 'branchName', v_link.branch_name, 'branchCode', v_link.branch_code, 'submittedAt', v_link.submitted_at, 'respondentName', v_link.respondent_name, 'signature', v_link.signature, 'roundId', v_round.id, 'roundTitle', v_round.title, 'roundStatus', CASE WHEN v_round.status = 'closed' THEN 'closed' ELSE 'open' END, 'supplierName', COALESCE(v_supplier_name, 'Fornecedor'), 'items', v_items);
END; $$;