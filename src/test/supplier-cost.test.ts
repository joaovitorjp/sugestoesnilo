import { describe, expect, it } from "vitest";
import { buildCostLookup, resolveItemCost } from "@/lib/round-math";

const products = [
  {
    id: "p1",
    code: "SEA-900",
    supplier_code: "SEA-900",
    cost: 8.99,
    cost_updated_at: "2026-12-01T12:00:00Z",
  },
  { id: "p2", code: "MAR-100", supplier_code: "mar-100", cost: null, cost_updated_at: null },
];

describe("resolveItemCost", () => {
  const lookup = buildCostLookup(products);

  it("usa o custo do produto vinculado quando o item tem product_id", () => {
    expect(resolveItemCost({ product_id: "p1", supplier_code: "SEA-900" }, lookup)).toEqual({
      cost: 8.99,
      updatedAt: "2026-12-01T12:00:00Z",
    });
  });

  it("usa o código do fornecedor quando o item não tem vínculo com o cadastro", () => {
    expect(resolveItemCost({ product_id: null, supplier_code: "MAR-100" }, lookup)).toEqual({
      cost: null,
      updatedAt: null,
    });
  });

  it("retorna null quando nenhum produto do fornecedor corresponde ao item", () => {
    expect(resolveItemCost({ product_id: null, supplier_code: "NAO-EXISTE" }, lookup)).toBeNull();
  });
});
