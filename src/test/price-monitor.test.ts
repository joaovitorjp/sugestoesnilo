import { describe, expect, it } from "vitest";
import {
  isExemptPriceMonitorSupplier,
  resolveCheaperMatches,
} from "@/lib/price-monitor";

describe("price-monitor rules", () => {
  it("descarta apenas SEARA, PERDIGÃO e SUPER FRANGO (sem diferenciar acentos ou caixa)", () => {
    expect(isExemptPriceMonitorSupplier("SEARA")).toBe(true);
    expect(isExemptPriceMonitorSupplier("Seara Alimentos")).toBe(true);
    expect(isExemptPriceMonitorSupplier("Perdigão")).toBe(true);
    expect(isExemptPriceMonitorSupplier("PERDIGAO")).toBe(true);
    expect(isExemptPriceMonitorSupplier("Super Frango")).toBe(true);
    expect(isExemptPriceMonitorSupplier("SUPER FRANGO LTDA")).toBe(true);

    expect(isExemptPriceMonitorSupplier("FRIATO")).toBe(false);
    expect(isExemptPriceMonitorSupplier("MAROMBI")).toBe(false);
    expect(isExemptPriceMonitorSupplier("AURORA")).toBe(false);
  });

  it("trava item mais caro (ex.: Marombi 9,99 vs Friato 8,99) com mensagem indicando o mais barato", () => {
    const decisions = resolveCheaperMatches({
      targetSupplierId: "sup-marombi",
      targetSupplierName: "MAROMBI",
      targets: [
        {
          roundItemId: "item-1",
          name: "Coxinha da Asa IQF 1kg",
          weight: "1kg",
          niloCode: "1001",
          cost: 9.99,
          wasManuallyUnlocked: false,
        },
      ],
      competitors: [
        {
          productId: "prod-friato",
          supplierId: "sup-friato",
          supplierName: "FRIATO",
          name: "Coxinha da Asa IQF",
          weight: "1kg",
          niloCode: "1001",
          cost: 8.99,
        },
      ],
      proposedMatches: [{ roundItemId: "item-1", competitorProductId: "prod-friato" }],
    });

    expect(decisions).toHaveLength(1);
    const first = decisions[0];
    expect(first?.priceLocked).toBe(true);
    expect(first?.cheaperFound).toBe(true);
    expect(first?.priceLockCheaperSupplier).toBe("FRIATO");
    expect(first?.priceLockCheaperCost).toBe(8.99);
    expect(first?.priceLockItemCost).toBe(9.99);
    expect(first?.priceLockMessage).toContain("FRIATO");
    expect(first?.priceLockMessage).toContain("8,99");
    expect(first?.priceLockMessage).toContain("9,99");
  });

  it("não trava itens quando o fornecedor da rodada é isento (Seara, Perdigão ou Super Frango)", () => {
    for (const exemptName of ["SEARA", "PERDIGÃO", "SUPER FRANGO"]) {
      const decisions = resolveCheaperMatches({
        targetSupplierId: "sup-exempt",
        targetSupplierName: exemptName,
        targets: [
          {
            roundItemId: "item-1",
            name: "Coxinha da Asa IQF 1kg",
            weight: "1kg",
            niloCode: "1001",
            cost: 12.0,
            wasManuallyUnlocked: false,
          },
        ],
        competitors: [
          {
            productId: "prod-friato",
            supplierId: "sup-friato",
            supplierName: "FRIATO",
            name: "Coxinha da Asa IQF 1kg",
            weight: "1kg",
            niloCode: "1001",
            cost: 8.99,
          },
        ],
        proposedMatches: [{ roundItemId: "item-1", competitorProductId: "prod-friato" }],
      });

      expect(decisions[0]?.priceLocked).toBe(false);
      expect(decisions[0]?.cheaperFound).toBe(false);
    }
  });

  it("descarta concorrentes isentos (Seara, Perdigão, Super Frango) ao avaliar trava de outros fornecedores", () => {
    const decisions = resolveCheaperMatches({
      targetSupplierId: "sup-marombi",
      targetSupplierName: "MAROMBI",
      targets: [
        {
          roundItemId: "item-1",
          name: "Coxinha da Asa IQF 1kg",
          weight: "1kg",
          niloCode: "1001",
          cost: 9.99,
          wasManuallyUnlocked: false,
        },
      ],
      competitors: [
        {
          productId: "prod-seara",
          supplierId: "sup-seara",
          supplierName: "SEARA",
          name: "Coxinha da Asa IQF 1kg",
          weight: "1kg",
          niloCode: "1001",
          cost: 7.5,
        },
      ],
      proposedMatches: [{ roundItemId: "item-1", competitorProductId: "prod-seara" }],
    });

    expect(decisions[0]?.priceLocked).toBe(false);
    expect(decisions[0]?.cheaperFound).toBe(false);
  });

  it("preserva desbloqueio manual do comprador e escolhe o concorrente mais barato", () => {
    const decisions = resolveCheaperMatches({
      targetSupplierId: "sup-marombi",
      targetSupplierName: "MAROMBI",
      targets: [
        {
          roundItemId: "item-1",
          name: "Coxinha da Asa IQF 1kg",
          weight: "1kg",
          niloCode: "1001",
          cost: 9.99,
          wasManuallyUnlocked: true,
        },
        {
          roundItemId: "item-2",
          name: "Peito de Frango 1kg",
          weight: "1kg",
          niloCode: "1002",
          cost: 10.0,
          wasManuallyUnlocked: false,
        },
      ],
      competitors: [
        {
          productId: "prod-a",
          supplierId: "sup-a",
          supplierName: "FORNECEDOR A",
          name: "Coxinha da Asa IQF 1kg",
          weight: "1kg",
          niloCode: "1001",
          cost: 9.5,
        },
        {
          productId: "prod-friato",
          supplierId: "sup-friato",
          supplierName: "FRIATO",
          name: "Coxinha da Asa IQF 1kg",
          weight: "1kg",
          niloCode: "1001",
          cost: 8.99,
        },
        {
          productId: "prod-same-price",
          supplierId: "sup-b",
          supplierName: "FORNECEDOR B",
          name: "Peito de Frango 1kg",
          weight: "1kg",
          niloCode: "1002",
          cost: 10.0,
        },
      ],
      proposedMatches: [
        { roundItemId: "item-1", competitorProductId: "prod-a" },
        { roundItemId: "item-1", competitorProductId: "prod-friato" },
        { roundItemId: "item-2", competitorProductId: "prod-same-price" },
      ],
    });

    expect(decisions[0]?.priceLocked).toBe(false);
    expect(decisions[0]?.cheaperFound).toBe(true);
    expect(decisions[0]?.priceLockCheaperSupplier).toBe("FRIATO");
    expect(decisions[0]?.priceLockCheaperCost).toBe(8.99);

    expect(decisions[1]?.priceLocked).toBe(false);
    expect(decisions[1]?.cheaperFound).toBe(false);
  });
});