export interface MatrixItem {
  id: string;
  nilo_code: string;
  supplier_code: string;
  name: string;
  weight: string;
  image_url: string;
}

export interface MatrixBranchLink {
  id: string;
  branch_id: string;
  branch_name: string;
  branch_code: string;
  token: string;
  submitted_at: string | null;
  closed_at?: string | null;
  respondent_name: string;
  signature?: unknown;
}

export interface MatrixResponse {
  round_item_id: string;
  branch_link_id: string;
  quantity: number;
}

/** Linha de produto do fornecedor com o custo preenchido por ele. */
export interface SupplierCostRow {
  id: string;
  code: string;
  supplier_code: string;
  cost: number | null;
  cost_updated_at: string | null;
}

export interface ItemCost {
  cost: number | null;
  updatedAt: string | null;
}

function normalizeProductKey(value: string | undefined | null): string {
  return (value ?? "").trim().toUpperCase();
}

/** Indexa os custos do fornecedor por vínculo (product_id) e por código. */
export function buildCostLookup(products: SupplierCostRow[]) {
  const byId = new Map<string, ItemCost>();
  const byCode = new Map<string, ItemCost>();
  for (const product of products) {
    const cost: ItemCost = { cost: product.cost, updatedAt: product.cost_updated_at };
    byId.set(product.id, cost);
    for (const key of [product.supplier_code, product.code]) {
      const normalized = normalizeProductKey(key);
      if (normalized && !byCode.has(normalized)) byCode.set(normalized, cost);
    }
  }
  return { byId, byCode };
}

export type CostLookup = ReturnType<typeof buildCostLookup>;

/**
 * Preço informado pelo fornecedor para um item da rodada: primeiro pelo
 * vínculo direto do item, depois pelo código do fornecedor (itens incluídos
 * ou copiados manualmente não têm vínculo).
 */
export function resolveItemCost(
  item: { product_id?: string | null; supplier_code: string; code?: string },
  lookup: CostLookup,
): ItemCost | null {
  if (item.product_id) {
    const linked = lookup.byId.get(item.product_id);
    if (linked) return linked;
  }
  for (const key of [item.supplier_code, item.code ?? ""]) {
    const normalized = normalizeProductKey(key);
    if (!normalized) continue;
    const found = lookup.byCode.get(normalized);
    if (found) return found;
  }
  return null;
}

/** Parse user-typed box quantity into a valid non-negative integer (0..99999). */
export function parseBoxQuantity(raw: string | number): number | null {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || !Number.isInteger(raw) || raw < 0 || raw > 99999) return null;
    return raw;
  }
  const trimmed = raw.trim();
  if (trimmed === "") return 0;
  if (!/^\d+$/.test(trimmed)) return null;
  const num = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(num) || num < 0 || num > 99999) return null;
  return num;
}

/** Build a fast lookup map keyed by `${round_item_id}:${branch_link_id}`. */
export function buildQuantityLookup(responses: MatrixResponse[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const r of responses) {
    map.set(`${r.round_item_id}:${r.branch_link_id}`, Math.max(0, r.quantity));
  }
  return map;
}

export function computeItemTotal(
  itemId: string,
  branchLinks: Pick<MatrixBranchLink, "id">[],
  lookup: Map<string, number>,
): number {
  let sum = 0;
  for (const link of branchLinks) {
    sum += lookup.get(`${itemId}:${link.id}`) ?? 0;
  }
  return sum;
}

export function computeBranchTotal(
  branchLinkId: string,
  items: Pick<MatrixItem, "id">[],
  lookup: Map<string, number>,
): number {
  let sum = 0;
  for (const item of items) {
    sum += lookup.get(`${item.id}:${branchLinkId}`) ?? 0;
  }
  return sum;
}

export function computeGrandTotal(
  items: Pick<MatrixItem, "id">[],
  branchLinks: Pick<MatrixBranchLink, "id">[],
  lookup: Map<string, number>,
): number {
  let sum = 0;
  for (const item of items) {
    sum += computeItemTotal(item.id, branchLinks, lookup);
  }
  return sum;
}
