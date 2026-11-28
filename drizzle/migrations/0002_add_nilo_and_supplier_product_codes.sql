ALTER TABLE public.supplier_products ADD COLUMN nilo_code text NOT NULL DEFAULT '';
ALTER TABLE public.supplier_products ADD COLUMN supplier_code text NOT NULL DEFAULT '';
UPDATE public.supplier_products SET supplier_code = code WHERE supplier_code = '';
COMMENT ON COLUMN public.supplier_products.code IS 'DEPRECATED: replaced by supplier_code; kept temporarily for deployed clients';

ALTER TABLE public.round_items ADD COLUMN nilo_code text NOT NULL DEFAULT '';
ALTER TABLE public.round_items ADD COLUMN supplier_code text NOT NULL DEFAULT '';
UPDATE public.round_items SET supplier_code = code WHERE supplier_code = '';
COMMENT ON COLUMN public.round_items.code IS 'DEPRECATED: replaced by supplier_code; kept temporarily for deployed clients';