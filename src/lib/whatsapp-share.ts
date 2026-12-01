const DATE_FORMATTER = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "America/Sao_Paulo",
});

/**
 * Normaliza um telefone brasileiro para o formato E.164 sem "+" usado pelo wa.me.
 * Aceita DDD + número (10 ou 11 dígitos) ou já com DDI 55 (12 ou 13 dígitos).
 * Retorna "" se estiver vazio ou inválido.
 */
export function normalizeBrazilianWhatsApp(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) {
    return digits;
  }
  return "";
}

export function validateOptionalWhatsApp(raw: string): string | null {
  if (!raw.trim()) return null;
  if (!normalizeBrazilianWhatsApp(raw)) {
    return "Informe um WhatsApp válido com DDD (ex.: (11) 99999-9999).";
  }
  return null;
}

export function formatBrazilianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  const local =
    (digits.length === 12 || digits.length === 13) && digits.startsWith("55")
      ? digits.slice(2)
      : digits;
  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  if (local.length === 10) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return raw.trim();
}

export function formatSuggestionDate(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return DATE_FORMATTER.format(new Date());
  }
  return DATE_FORMATTER.format(date);
}

function formatBranchLabel(branchName: string, branchCode?: string): string {
  const cleanCode = branchCode?.trim();
  return cleanCode ? `${branchName} (${cleanCode})` : branchName;
}

export interface BranchWhatsAppMessageParams {
  supplierName: string;
  repName?: string;
  roundTitle: string;
  branchName: string;
  branchCode?: string;
  createdAt: string | Date;
  linkUrl: string;
}

export function buildBranchWhatsAppMessage(params: BranchWhatsAppMessageParams): string {
  const greeting = params.repName?.trim() ? `Olá, ${params.repName.trim()}!` : "Olá!";
  const branchLabel = formatBranchLabel(params.branchName, params.branchCode);
  const dateLabel = formatSuggestionDate(params.createdAt);

  return [
    `${greeting} Segue o link da sugestão de pedido — *Nilo Atacadista*:`,
    "",
    `*Fornecedor:* ${params.supplierName}`,
    `*Sugestão:* ${params.roundTitle}`,
    `*Loja:* ${branchLabel}`,
    `*Data:* ${dateLabel}`,
    "",
    "Acesse para preencher as quantidades em caixas:",
    params.linkUrl,
  ].join("\n");
}

export interface AllBranchesWhatsAppMessageParams {
  supplierName: string;
  repName?: string;
  roundTitle: string;
  createdAt: string | Date;
  branches: Array<{
    branchName: string;
    branchCode?: string;
    linkUrl: string;
  }>;
}

export function buildAllBranchesWhatsAppMessage(params: AllBranchesWhatsAppMessageParams): string {
  const greeting = params.repName?.trim() ? `Olá, ${params.repName.trim()}!` : "Olá!";
  const dateLabel = formatSuggestionDate(params.createdAt);
  const branchLines = params.branches.map(
    (b) => `• *${formatBranchLabel(b.branchName, b.branchCode)}:* ${b.linkUrl}`,
  );

  return [
    `${greeting} Seguem os links das sugestões de pedido — *Nilo Atacadista*:`,
    "",
    `*Fornecedor:* ${params.supplierName}`,
    `*Sugestão:* ${params.roundTitle}`,
    `*Data:* ${dateLabel}`,
    "",
    "*Links por loja:*",
    ...branchLines,
  ].join("\n");
}

export interface PriceTableWhatsAppMessageParams {
  supplierName: string;
  repName?: string;
  date?: string | Date;
  linkUrl: string;
}

export function buildPriceTableWhatsAppMessage(params: PriceTableWhatsAppMessageParams): string {
  const greeting = params.repName?.trim() ? `Olá, ${params.repName.trim()}!` : "Olá!";
  const dateLabel = formatSuggestionDate(params.date ?? new Date());

  return [
    `${greeting} Segue o link para atualização da tabela de preços — *Nilo Atacadista*:`,
    "",
    `*Fornecedor:* ${params.supplierName}`,
    `*Data:* ${dateLabel}`,
    "",
    "Acesse para atualizar os custos dos produtos:",
    params.linkUrl,
  ].join("\n");
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const normalized = normalizeBrazilianWhatsApp(phone);
  const encoded = encodeURIComponent(message);
  return normalized
    ? `https://wa.me/${normalized}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}