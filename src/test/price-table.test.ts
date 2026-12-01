import { describe, expect, it } from "vitest";
import {
  formatBrazilianCurrency,
  formatCurrencyInput,
  parseBrazilianCurrency,
} from "@/lib/price-format";
import { buildPriceTableWhatsAppMessage } from "@/lib/whatsapp-share";

describe("parseBrazilianCurrency", () => {
  it("retorna null para campo vazio", () => {
    expect(parseBrazilianCurrency("")).toBeNull();
    expect(parseBrazilianCurrency("   ")).toBeNull();
  });

  it("interpreta valores brasileiros com vírgula, ponto e prefixo R$", () => {
    expect(parseBrazilianCurrency("12,50")).toBe(12.5);
    expect(parseBrazilianCurrency("12.50")).toBe(12.5);
    expect(parseBrazilianCurrency("1.234,56")).toBe(1234.56);
    expect(parseBrazilianCurrency("R$ 45,90")).toBe(45.9);
    expect(parseBrazilianCurrency("0")).toBe(0);
  });

  it("rejeita valores negativos, não numéricos ou acima do limite", () => {
    expect(parseBrazilianCurrency("-10,00")).toBe("invalid");
    expect(parseBrazilianCurrency("abc")).toBe("invalid");
    expect(parseBrazilianCurrency("12,345")).toBe("invalid");
    expect(parseBrazilianCurrency("10000000")).toBe("invalid");
  });
});

describe("formatBrazilianCurrency e formatCurrencyInput", () => {
  it("formata valores válidos e trata nulos", () => {
    expect(formatBrazilianCurrency(null)).toBe("-");
    expect(formatBrazilianCurrency(12.5)).toContain("12,50");
    expect(formatCurrencyInput(12.5)).toBe("12,50");
    expect(formatCurrencyInput(null)).toBe("");
  });
});

describe("buildPriceTableWhatsAppMessage", () => {
  it("monta mensagem de tabela de preços com fornecedor, representante, data e link", () => {
    const msg = buildPriceTableWhatsAppMessage({
      supplierName: "Seara",
      repName: "Marcos",
      date: "2026-12-01T12:00:00Z",
      linkUrl: "https://sugestoesnilo.lovable.app/precos/abc123token",
    });
    expect(msg).toContain("Olá, Marcos!");
    expect(msg).toContain("*Nilo Atacadista*");
    expect(msg).toContain("*Fornecedor:* Seara");
    expect(msg).toContain("*Data:* 01/12/2026");
    expect(msg).toContain("https://sugestoesnilo.lovable.app/precos/abc123token");
  });
});