CREATE OR REPLACE FUNCTION public.valid_branch_signature(p_signature jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE v_stroke jsonb; v_point jsonb; v_first jsonb; v_count integer := 0; v_has_ink boolean := false;
BEGIN
  IF jsonb_typeof(p_signature) IS DISTINCT FROM 'object' OR jsonb_typeof(p_signature->'strokes') IS DISTINCT FROM 'array' THEN RETURN false; END IF;
  IF p_signature ? 'aspectRatio' THEN
    IF jsonb_typeof(p_signature->'aspectRatio') IS DISTINCT FROM 'number' THEN RETURN false; END IF;
    IF (p_signature->>'aspectRatio')::numeric NOT BETWEEN 0.25 AND 5 THEN RETURN false; END IF;
  END IF;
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