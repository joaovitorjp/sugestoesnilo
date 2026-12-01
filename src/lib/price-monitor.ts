import { formatBrazilianCurrency } from "@/lib/price-format";

export const EXEMPT_PRICE_MONITOR_SUPPLIERS = [
  "SEARA",
  "PERDIGAO",
  "SUPER FRANGO",
] as const;

/** Normaliza nome de fornecedor removendo acentos, espaços extras e diferenciando caixa. */
export function normalizeSupplierName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

/**
 * Retorna true quando o fornecedor está descartado do monitoramento e trava de preços:
 * apenas SEARA, PERDIGÃO e SUPER FRANGO.
 */
export function isExemptPriceMonitorSupplier(supplierName: string): boolean {
  const normalized = normalizeSupplierName(supplierName);
  if (!normalized) return false;
  return EXEMPT_PRICE_MONITOR_SUPPLIERS.some(
    (exempt) =>
      normalized === exempt ||
      normalized.startsWith(`${exempt} `) ||
      normalized.endsWith(` ${exempt}`) ||
      normalized.includes(` ${exempt} `),
  );
}

export function formatPriceLockMessage(params: {
  cheaperSupplier: string;
  cheaperCost: number;
  itemCost: number;
}): string {
  const cheaper = formatBrazilianCurrency(params.cheaperCost);
  const current = formatBrazilianCurrency(params.itemCost);
  return `${params.cheaperSupplier} está mais barato (${cheaper} vs ${current})`;
}

export interface MonitorTargetItem {
  roundItemId: string;
  name: string;
  weight: string;
  niloCode: string;
  cost: number | null;
  wasManuallyUnlocked: boolean;
}

export interface MonitorCompetitorProduct {
  productId: string;
  supplierId: string;
  supplierName: string;
  name: string;
  weight: string;
  niloCode: string;
  cost: number | null;
}

export interface AiProposedPriceMatch {
  roundItemId: string;
  competitorProductId: string;
}

export interface ResolvedItemPriceDecision {
  roundItemId: string;
  priceLocked: boolean;
  priceLockMessage: string;
  priceLockCheaperSupplier: string;
  priceLockCheaperCost: number | null;
  priceLockItemCost: number | null;
  cheaperFound: boolean;
}

/**
 * Valida os pares equivalentes sugeridos pela IA contra os custos reais do banco
 * e aplica a regra de descarte (SEARA, PERDIGÃO e SUPER FRANGO) e desbloqueio manual.
 */
export function resolveCheaperMatches(params: {
  targetSupplierId: string;
  targetSupplierName: string;
  targets: MonitorTargetItem[];
  competitors: MonitorCompetitorProduct[];
  proposedMatches: AiProposedPriceMatch[];
}): ResolvedItemPriceDecision[] {
  const targetExempt = isExemptPriceMonitorSupplier(params.targetSupplierName);
  if (targetExempt) {
    return params.targets.map((t) => ({
      roundItemId: t.roundItemId,
      priceLocked: false,
      priceLockMessage: "",
      priceLockCheaperSupplier: "",
      priceLockCheaperCost: null,
      priceLockItemCost: t.cost,
      cheaperFound: false,
    }));
  }

  const competitorById = new Map<string, MonitorCompetitorProduct>();
  for (const c of params.competitors) {
    if (c.supplierId === params.targetSupplierId) continue;
    if (isExemptPriceMonitorSupplier(c.supplierName)) continue;
    if (c.cost === null || !Number.isFinite(c.cost) || c.cost <= 0) continue;
    competitorById.set(c.productId, c);
  }

  const cheapestByItem = new Map<string, MonitorCompetitorProduct>();
  const targetById = new Map<string, MonitorTargetItem>();
  for (const t of params.targets) {
    targetById.set(t.roundItemId, t);
  }

  for (const match of params.proposedMatches) {
    const target = targetById.get(match.roundItemId);
    const competitor = competitorById.get(match.competitorProductId);
    if (!target || !competitor) continue;
    if (target.cost === null || !Number.isFinite(target.cost) || target.cost <= 0) continue;
    if (competitor.cost === null || competitor.cost >= target.cost) continue;

    const existing = cheapestByItem.get(target.roundItemId);
    if (!existing || (existing.cost !== null && competitor.cost < existing.cost)) {
      cheapestByItem.set(target.roundItemId, competitor);
    }
  }

  return params.targets.map((target) => {
    const cheaper = cheapestByItem.get(target.roundItemId);
    if (!cheaper || cheaper.cost === null || target.cost === null) {
      return {
        roundItemId: target.roundItemId,
        priceLocked: false,
        priceLockMessage: "",
        priceLockCheaperSupplier: "",
        priceLockCheaperCost: null,
        priceLockItemCost: target.cost,
        cheaperFound: false,
      };
    }

    const message = formatPriceLockMessage({
      cheaperSupplier: cheaper.supplierName,
      cheaperCost: cheaper.cost,
      itemCost: target.cost,
    });

    return {
      roundItemId: target.roundItemId,
      priceLocked: !target.wasManuallyUnlocked,
      priceLockMessage: message,
      priceLockCheaperSupplier: cheaper.supplierName,
      priceLockCheaperCost: cheaper.cost,
      priceLockItemCost: target.cost,
      cheaperFound: true,
    };
  });
}