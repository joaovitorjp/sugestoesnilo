import { describe, expect, it } from "vitest";
import { parseProductRowsFromMatrix } from "@/lib/excel-import";

describe("importação do mix com dois códigos", () => {
  it("lê código Nilo e código do fornecedor em colunas separadas", () => {
    const rows = parseProductRowsFromMatrix([
      ["Código Nilo", "Código do Fornecedor", "Produto", "Gramatura"],
      ["10421", "SEA-900", "Linguiça Toscana", "5kg"],
    ]);
    expect(rows[0]).toMatchObject({
      nilo_code: "10421",
      supplier_code: "SEA-900",
      name: "Linguiça Toscana",
      weight: "5kg",
    });
  });

  it("mantém compatibilidade com a coluna Código das planilhas antigas", () => {
    const rows = parseProductRowsFromMatrix([
      ["Código", "Produto", "Gramatura"],
      ["SEA-900", "Linguiça Toscana", "5kg"],
    ]);
    expect(rows[0]).toMatchObject({ nilo_code: "", supplier_code: "SEA-900" });
  });
});
