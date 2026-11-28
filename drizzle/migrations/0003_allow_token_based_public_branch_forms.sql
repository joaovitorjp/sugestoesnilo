CREATE OR REPLACE FUNCTION public.get_branch_form(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_link public.round_branch_links%ROWTYPE;
  v_round public.suggestion_rounds%ROWTYPE;
  v_supplier_name text;
  v_items jsonb;
BEGIN
  SELECT * INTO v_link FROM public.round_branch_links WHERE token = p_token LIMIT 1;
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT * INTO v_round FROM public.suggestion_rounds WHERE id = v_link.round_id;
  SELECT name INTO v_supplier_name FROM public.suppliers WHERE id = v_round.supplier_id;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', ri.id,
      'niloCode', ri.nilo_code,
      'supplierCode', ri.supplier_code,
      'name', ri.name,
      'weight', ri.weight,
      'imageUrl', ri.image_url,
      'quantity', COALESCE(rr.quantity, 0)
    ) ORDER BY ri.sort_order, ri.created_at
  ), '[]'::jsonb)
  INTO v_items
  FROM public.round_items ri
  LEFT JOIN public.round_responses rr
    ON rr.round_item_id = ri.id AND rr.branch_link_id = v_link.id
  WHERE ri.round_id = v_round.id;

  RETURN jsonb_build_object(
    'branchLinkId', v_link.id,
    'branchName', v_link.branch_name,
    'branchCode', v_link.branch_code,
    'submittedAt', v_link.submitted_at,
    'respondentName', v_link.respondent_name,
    'roundId', v_round.id,
    'roundTitle', v_round.title,
    'roundStatus', CASE WHEN v_round.status = 'closed' THEN 'closed' ELSE 'open' END,
    'supplierName', COALESCE(v_supplier_name, 'Fornecedor'),
    'items', v_items
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_branch_form(
  p_token text,
  p_respondent_name text,
  p_quantities jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_link public.round_branch_links%ROWTYPE;
  v_round public.suggestion_rounds%ROWTYPE;
  v_entry jsonb;
  v_item_id uuid;
  v_quantity integer;
  v_now timestamptz := now();
BEGIN
  SELECT * INTO v_link FROM public.round_branch_links WHERE token = p_token LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Link inválido ou não encontrado.'; END IF;

  SELECT * INTO v_round FROM public.suggestion_rounds WHERE id = v_link.round_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sugestão não encontrada.'; END IF;
  IF v_round.status <> 'open' THEN RAISE EXCEPTION 'Esta sugestão já foi encerrada pelo comprador.'; END IF;
  IF char_length(COALESCE(p_respondent_name, '')) > 120 THEN RAISE EXCEPTION 'Nome do responsável muito longo.'; END IF;
  IF jsonb_typeof(p_quantities) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Quantidades inválidas.'; END IF;

  FOR v_entry IN SELECT value FROM jsonb_array_elements(p_quantities)
  LOOP
    IF (v_entry->>'roundItemId') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      OR (v_entry->>'quantity') !~ '^[0-9]{1,5}$' THEN
      CONTINUE;
    END IF;

    v_item_id := (v_entry->>'roundItemId')::uuid;
    v_quantity := (v_entry->>'quantity')::integer;
    IF v_quantity < 0 OR v_quantity > 99999 THEN CONTINUE; END IF;

    INSERT INTO public.round_responses (
      round_id, round_item_id, branch_link_id, user_id, quantity, updated_at
    )
    SELECT v_round.id, v_item_id, v_link.id, v_link.user_id, v_quantity, v_now
    WHERE EXISTS (
      SELECT 1 FROM public.round_items WHERE id = v_item_id AND round_id = v_round.id
    )
    ON CONFLICT (round_item_id, branch_link_id)
    DO UPDATE SET quantity = EXCLUDED.quantity, updated_at = EXCLUDED.updated_at;
  END LOOP;

  UPDATE public.round_branch_links
  SET submitted_at = v_now, respondent_name = COALESCE(p_respondent_name, '')
  WHERE id = v_link.id;

  RETURN jsonb_build_object('ok', true, 'submittedAt', v_now);
END;
$$;

REVOKE ALL ON FUNCTION public.get_branch_form(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_branch_form(text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_branch_form(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_branch_form(text, text, jsonb) TO anon, authenticated;

CREATE POLICY "Public product images are readable"
ON storage.objects FOR SELECT TO anon
USING (bucket_id = 'product-images');