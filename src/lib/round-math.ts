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
  respondent_name: string;
  signature?: unknown;
}

export interface MatrixResponse {
  round_item_id: string;
  branch_link_id: string;
  quantity: number;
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
