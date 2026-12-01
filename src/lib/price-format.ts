const BRL_FORMATTER = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const INPUT_FORMATTER = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: false,
});

export const MAX_PRODUCT_COST = 9_999_999.99;

/**
 * Converte texto digitado em valor numérico de custo (em R$).
 * Retorna:
 * - `null` quando o campo está vazio
 * - `number` arredondado em 2 casas quando válido (>= 0 e <= 9.999.999,99)
 * - `"invalid"` quando contém formato inválido, negativo ou fora do limite
 */
export function parseBrazilianCurrency(raw: string): number | null | "invalid" {
  const trimmed = raw.trim().replace(/^R\$\s*/i, "").replace(/\s+/g, "");
  if (!trimmed) return null;
  if (trimmed.startsWith("-")) return "invalid";

  let normalized = trimmed;
  const hasComma = normalized.includes(",");
  const hasDot = normalized.includes(".");

  if (hasComma && hasDot) {
    // Ex.: 1.234,56 -> 1234.56
    if (normalized.lastIndexOf(",") < normalized.lastIndexOf(".")) {
      return "invalid";
    }
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  } else if (hasComma) {
    if ((normalized.match(/,/g) ?? []).length > 1) return "invalid";
    normalized = normalized.replace(",", ".");
  } else if (hasDot) {
    const dotCount = (normalized.match(/\./g) ?? []).length;
    if (dotCount > 1) {
      // Ex.: 1.234.567 -> separador de milhar
      if (!/^\d{1,3}(\.\d{3})+$/.test(normalized)) return "invalid";
      normalized = normalized.replace(/\./g, "");
    }
  }

  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return "invalid";
  }

  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0 || value > MAX_PRODUCT_COST) {
    return "invalid";
  }

  return Math.round(value * 100) / 100;
}

export function formatBrazilianCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "-";
  }
  return BRL_FORMATTER.format(value);
}

export function formatCurrencyInput(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "";
  }
  return INPUT_FORMATTER.format(value);
}