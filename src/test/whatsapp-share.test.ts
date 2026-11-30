import { describe, expect, it } from "vitest";
import {
  buildAllBranchesWhatsAppMessage,
  buildBranchWhatsAppMessage,
  buildWhatsAppUrl,
  formatBrazilianPhone,
  normalizeBrazilianWhatsApp,
  validateOptionalWhatsApp,
} from "@/lib/whatsapp-share";

describe("whatsapp-share", () => {
  it("normaliza telefones brasileiros com e sem DDI 55", () => {
    expect(normalizeBrazilianWhatsApp("(11) 98765-4321")).toBe("5511987654321");
    expect(normalizeBrazilianWhatsApp("1133334444")).toBe("551133334444");
    expect(normalizeBrazilianWhatsApp("+55 (71) 99999-8888")).toBe("5571999998888");
    expect(normalizeBrazilianWhatsApp("12345")).toBe("");
    expect(normalizeBrazilianWhatsApp("")).toBe("");
  });

  it("valida campo opcional de WhatsApp", () => {
    expect(validateOptionalWhatsApp("")).toBeNull();
    expect(validateOptionalWhatsApp("   ")).toBeNull();
    expect(validateOptionalWhatsApp("(11) 99999-9999")).toBeNull();
    expect(validateOptionalWhatsApp("9999-9999")).not.toBeNull();
  });

  it("formata telefone brasileiro para exibição", () => {
    expect(formatBrazilianPhone("5511987654321")).toBe("(11) 98765-4321");
    expect(formatBrazilianPhone("551133334444")).toBe("(11) 3333-4444");
  });

  it("monta mensagem individual com Nilo Atacadista, loja, data, fornecedor e link", () => {
    const msg = buildBranchWhatsAppMessage({
      supplierName: "Seara",
      repName: "Marcos",
      roundTitle: "Sugestão Seara — Semana 48",
      branchName: "Loja Centro",
      branchCode: "L01",
      createdAt: "2026-11-30T14:58:00.000Z",
      linkUrl: "https://sugestoesnilo.lovable.app/p/abc123",
    });

    expect(msg).toContain("Olá, Marcos!");
    expect(msg).toContain("*Nilo Atacadista*");
    expect(msg).toContain("*Fornecedor:* Seara");
    expect(msg).toContain("*Sugestão:* Sugestão Seara — Semana 48");
    expect(msg).toContain("*Loja:* Loja Centro (L01)");
    expect(msg).toContain("*Data:* 30/11/2026");
    expect(msg).toContain("https://sugestoesnilo.lovable.app/p/abc123");
  });

  it("monta mensagem consolidada com todas as lojas e gera link wa.me correto", () => {
    const msg = buildAllBranchesWhatsAppMessage({
      supplierName: "Sadia",
      roundTitle: "Sugestão Sadia",
      createdAt: "2026-11-30T14:58:00.000Z",
      branches: [
        { branchName: "Loja 01", branchCode: "F01", linkUrl: "https://example.com/p/1" },
        { branchName: "Loja 02", linkUrl: "https://example.com/p/2" },
      ],
    });

    expect(msg).toContain("*Nilo Atacadista*");
    expect(msg).toContain("*Data:* 30/11/2026");
    expect(msg).toContain("• *Loja 01 (F01):* https://example.com/p/1");
    expect(msg).toContain("• *Loja 02:* https://example.com/p/2");

    const urlWithPhone = buildWhatsAppUrl("(71) 99123-4567", msg);
    expect(urlWithPhone.startsWith("https://wa.me/5571991234567?text=")).toBe(true);
    expect(decodeURIComponent(urlWithPhone.split("?text=")[1] ?? "")).toBe(msg);

    const urlWithoutPhone = buildWhatsAppUrl("", msg);
    expect(urlWithoutPhone.startsWith("https://wa.me/?text=")).toBe(true);
  });
});