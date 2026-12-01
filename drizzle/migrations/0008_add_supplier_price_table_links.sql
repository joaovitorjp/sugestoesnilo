ALTER TABLE public.supplier_products
  ADD COLUMN IF NOT EXISTS cost numeric(12,2),
  ADD COLUMN IF NOT EXISTS cost_updated_at timestamptz;

ALTER TABLE public.supplier_products
  ADD CONSTRAINT supplier_products_cost_range
  CHECK (cost IS NULL OR (cost >= 0 AND cost <= 9999999.99));

CREATE TABLE public.supplier_price_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  supplier_id uuid NOT NULL UNIQUE REFERENCES public.suppliers(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text, '-', ''),
  is_active boolean NOT NULL DEFAULT true,
  respondent_name text NOT NULL DEFAULT '',
  last_submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.supplier_price_links TO authenticated;
GRANT ALL ON public.supplier_price_links TO service_role;

ALTER TABLE public.supplier_price_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own supplier price links"
ON public.supplier_price_links
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.get_supplier_price_form(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_link public.supplier_price_links%ROWTYPE;
  v_supplier public.suppliers%ROWTYPE;
  v_items jsonb;
BEGIN
  SELECT * INTO v_link
  FROM public.supplier_price_links
  WHERE token = p_token
  LIMIT 1;
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT * INTO v_supplier
  FROM public.suppliers
  WHERE id = v_link.supplier_id;
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', sp.id,
      'niloCode', sp.nilo_code,
      'supplierCode', sp.supplier_code,
      'name', sp.name,
      'weight', sp.weight,
      'imageUrl', sp.image_url,
      'cost', sp.cost,
      'costUpdatedAt', sp.cost_updated_at
    ) ORDER BY sp.sort_order, sp.created_at
  ), '[]'::jsonb)
  INTO v_items
  FROM public.supplier_products sp
  WHERE sp.supplier_id = v_supplier.id;

  RETURN jsonb_build_object(
    'linkId', v_link.id,
    'supplierId', v_supplier.id,
    'supplierName', v_supplier.name,
    'repName', v_supplier.rep_name,
    'isActive', v_link.is_active,
    'respondentName', v_link.respondent_name,
    'lastSubmittedAt', v_link.last_submitted_at,
    'items', v_items
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_supplier_price_form(
  p_token text,
  p_respondent_name text,
  p_prices jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_link public.supplier_price_links%ROWTYPE;
  v_entry jsonb;
  v_product_id uuid;
  v_cost numeric(12,2);
  v_now timestamptz := now();
  v_updated_count integer := 0;
  v_row_count integer := 0;
BEGIN
  SELECT * INTO v_link
  FROM public.supplier_price_links
  WHERE token = p_token
  LIMIT 1
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Link inválido ou não encontrado.';
  END IF;

  IF NOT v_link.is_active THEN
    RAISE EXCEPTION 'Este link de atualização de preços está pausado pelo comprador.';
  END IF;

  IF char_length(COALESCE(p_respondent_name, '')) > 120 THEN
    RAISE EXCEPTION 'Nome do responsável muito longo.';
  END IF;

  IF jsonb_typeof(p_prices) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Lista de preços inválida.';
  END IF;

  FOR v_entry IN SELECT value FROM jsonb_array_elements(p_prices)
  LOOP
    IF (v_entry->>'productId') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      CONTINUE;
    END IF;

    v_product_id := (v_entry->>'productId')::uuid;

    IF jsonb_typeof(v_entry->'cost') = 'null' THEN
      UPDATE public.supplier_products
      SET cost = NULL, cost_updated_at = v_now
      WHERE id = v_product_id
        AND supplier_id = v_link.supplier_id
        AND user_id = v_link.user_id
        AND cost IS NOT NULL;
      GET DIAGNOSTICS v_row_count = ROW_COUNT;
      v_updated_count := v_updated_count + v_row_count;
    ELSIF jsonb_typeof(v_entry->'cost') = 'number' THEN
      v_cost := round((v_entry->>'cost')::numeric, 2);
      IF v_cost < 0 OR v_cost > 9999999.99 THEN
        RAISE EXCEPTION 'Custo fora do limite permitido.';
      END IF;

      UPDATE public.supplier_products
      SET cost = v_cost, cost_updated_at = v_now
      WHERE id = v_product_id
        AND supplier_id = v_link.supplier_id
        AND user_id = v_link.user_id
        AND cost IS DISTINCT FROM v_cost;
      GET DIAGNOSTICS v_row_count = ROW_COUNT;
      v_updated_count := v_updated_count + v_row_count;
    END IF;
  END LOOP;

  UPDATE public.supplier_price_links
  SET last_submitted_at = v_now,
      respondent_name = COALESCE(p_respondent_name, '')
  WHERE id = v_link.id;

  RETURN jsonb_build_object(
    'ok', true,
    'submittedAt', v_now,
    'updatedCount', v_updated_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_supplier_price_form(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.submit_supplier_price_form(text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_supplier_price_form(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_supplier_price_form(text, text, jsonb) TO anon, authenticated;