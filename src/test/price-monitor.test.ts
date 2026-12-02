import { describe, expect, it } from "vitest";
import { resolveCheaperMatches } from "@/lib/price-monitor";

describe("price-monitor rules", () => {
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

  it("inclui SEARA, PERDIGÃO e SUPER FRANGO no monitoramento e trava quando estão mais caros", () => {
    for (const supplierName of ["SEARA", "PERDIGÃO", "SUPER FRANGO"]) {
      const decisions = resolveCheaperMatches({
        targetSupplierId: "sup-target",
        targetSupplierName: supplierName,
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

      expect(decisions[0]?.priceLocked).toBe(true);
      expect(decisions[0]?.cheaperFound).toBe(true);
      expect(decisions[0]?.priceLockCheaperSupplier).toBe("FRIATO");
      expect(decisions[0]?.priceLockMessage).toContain("FRIATO");
    }
  });

  it("considera SEARA, PERDIGÃO e SUPER FRANGO como concorrentes mais baratos ao travar outro fornecedor", () => {
    for (const cheaperSupplier of ["SEARA", "PERDIGÃO", "SUPER FRANGO"]) {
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
            productId: "prod-cheaper",
            supplierId: "sup-cheaper",
            supplierName: cheaperSupplier,
            name: "Coxinha da Asa IQF 1kg",
            weight: "1kg",
            niloCode: "1001",
            cost: 7.5,
          },
        ],
        proposedMatches: [{ roundItemId: "item-1", competitorProductId: "prod-cheaper" }],
      });

      expect(decisions[0]?.priceLocked).toBe(true);
      expect(decisions[0]?.cheaperFound).toBe(true);
      expect(decisions[0]?.priceLockCheaperSupplier).toBe(cheaperSupplier);
    }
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