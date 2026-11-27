-- 1. Filiais / Lojas
CREATE TABLE public.branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  name TEXT NOT NULL,
  code TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.branches TO authenticated;
GRANT ALL ON public.branches TO service_role;

ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own branches"
  ON public.branches
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 2. Fornecedores / Marcas
CREATE TABLE public.suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  name TEXT NOT NULL,
  rep_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.suppliers TO authenticated;
GRANT ALL ON public.suppliers TO service_role;

ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own suppliers"
  ON public.suppliers
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 3. Mix de Produtos por Fornecedor
CREATE TABLE public.supplier_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  weight TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_supplier_products_supplier ON public.supplier_products(supplier_id, sort_order);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.supplier_products TO authenticated;
GRANT ALL ON public.supplier_products TO service_role;

ALTER TABLE public.supplier_products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own supplier products"
  ON public.supplier_products
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 4. Rodadas de Sugestão de Pedido
CREATE TABLE public.suggestion_rounds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ
);

CREATE INDEX idx_suggestion_rounds_user_status ON public.suggestion_rounds(user_id, status, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.suggestion_rounds TO authenticated;
GRANT ALL ON public.suggestion_rounds TO service_role;

ALTER TABLE public.suggestion_rounds ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own suggestion rounds"
  ON public.suggestion_rounds
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 5. Itens da Rodada
CREATE TABLE public.round_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id UUID NOT NULL REFERENCES public.suggestion_rounds(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  product_id UUID REFERENCES public.supplier_products(id) ON DELETE SET NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  weight TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_round_items_round ON public.round_items(round_id, sort_order);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.round_items TO authenticated;
GRANT ALL ON public.round_items TO service_role;

ALTER TABLE public.round_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own round items"
  ON public.round_items
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 6. Links por Filial
CREATE TABLE public.round_branch_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id UUID NOT NULL REFERENCES public.suggestion_rounds(id) ON DELETE CASCADE,
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  branch_name TEXT NOT NULL,
  branch_code TEXT NOT NULL DEFAULT '',
  token TEXT NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text, '-', ''),
  submitted_at TIMESTAMPTZ,
  respondent_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (round_id, branch_id)
);

CREATE INDEX idx_round_branch_links_round ON public.round_branch_links(round_id);
CREATE INDEX idx_round_branch_links_token ON public.round_branch_links(token);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.round_branch_links TO authenticated;
GRANT ALL ON public.round_branch_links TO service_role;

ALTER TABLE public.round_branch_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own round branch links"
  ON public.round_branch_links
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- 7. Quantidades Sugeridas (em caixas)
CREATE TABLE public.round_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id UUID NOT NULL REFERENCES public.suggestion_rounds(id) ON DELETE CASCADE,
  round_item_id UUID NOT NULL REFERENCES public.round_items(id) ON DELETE CASCADE,
  branch_link_id UUID NOT NULL REFERENCES public.round_branch_links(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (round_item_id, branch_link_id)
);

CREATE INDEX idx_round_responses_round ON public.round_responses(round_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.round_responses TO authenticated;
GRANT ALL ON public.round_responses TO service_role;

ALTER TABLE public.round_responses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own round responses"
  ON public.round_responses
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Realtime para atualização dinâmica das respostas no painel do comprador
ALTER PUBLICATION supabase_realtime ADD TABLE public.round_branch_links;
ALTER PUBLICATION supabase_realtime ADD TABLE public.round_responses;
