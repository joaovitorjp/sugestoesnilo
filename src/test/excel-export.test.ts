import { describe, expect, it } from "vitest";
import { buildConsolidatedRows, buildResponseRows, type RoundExcelPayload } from "@/lib/excel-export";

const payload: RoundExcelPayload = {
  title: "Semana 48",
  supplierName: "Seara",
  status: "open",
  createdAt: "2026-11-28T10:00:00Z",
  closedAt: null,
  items: [
    {
      id: "item-1",
      nilo_code: "NILO-10421",
      supplier_code: "SEA-900",
      name: "Linguiça Toscana",
      weight: "5kg",
      image_url: "",
    },
  ],
  branchLinks: [
    {
      id: "link-1",
      branch_id: "branch-1",
      branch_name: "Filial Centro",
      branch_code: "01",
      token: "token",
      submitted_at: "2026-11-28T11:00:00Z",
      respondent_name: "Carlos",
    },
  ],
  responses: [{ round_item_id: "item-1", branch_link_id: "link-1", quantity: 7 }],
};

describe("exportação das respostas em Excel", () => {
  it("exporta separadamente o código Nilo e o código do fornecedor", () => {
    const rows = buildConsolidatedRows(payload);
    expect(rows[0]?.slice(0, 2)).toEqual(["Código Nilo", "Código do fornecedor"]);
    expect(rows[1]?.slice(0, 2)).toEqual(["NILO-10421", "SEA-900"]);
  });

  it("exporta a quantidade e o total de sete caixas", () => {
    const rows = buildConsolidatedRows(payload);
    expect(rows[1]?.slice(4)).toEqual([7, 7]);
    expect(rows[2]?.slice(4)).toEqual([7, 7]);
  });

  it("detalha a resposta com filial, responsável e quantidade", () => {
    const rows = buildResponseRows(payload);
    expect(rows[1]).toEqual([
      "Filial Centro",
      "01",
      "Carlos",
      new Date("2026-11-28T11:00:00Z").toLocaleString("pt-BR"),
      "NILO-10421",
      "SEA-900",
      "Linguiça Toscana",
      "5kg",
      7,
    ]);
  });
});
