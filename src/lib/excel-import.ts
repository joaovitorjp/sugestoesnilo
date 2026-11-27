import * as XLSX from "xlsx";

export interface ImportedProductRow {
  code: string;
  name: string;
  weight: string;
  image_url: string;
}

function normalizeHeader(value: unknown): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const CODE_KEYS = new Set(["codigo", "cod", "sku", "ean", "referencia", "ref", "code"]);
const NAME_KEYS = new Set(["produto", "nome", "descricao", "item", "name", "description"]);
const WEIGHT_KEYS = new Set(["gramatura", "peso", "embalagem", "unidade", "medida", "weight", "tam"]);
const IMAGE_KEYS = new Set(["imagem", "foto", "image", "imageurl", "url", "urlimagem", "linkfoto"]);

export function parseProductRowsFromMatrix(rows: unknown[][]): ImportedProductRow[] {
  if (rows.length === 0) return [];

  // Find header row in first 5 rows
  let headerIdx = -1;
  let codeCol = -1;
  let nameCol = -1;
  let weightCol = -1;
  let imageCol = -1;

  const scanLimit = Math.min(rows.length, 5);
  for (let i = 0; i < scanLimit; i++) {
    const row = rows[i];
    if (!row) continue;
    let c = -1;
    let n = -1;
    let w = -1;
    let img = -1;
    for (let col = 0; col < row.length; col++) {
      const norm = normalizeHeader(row[col]);
      if (!norm) continue;
      if (c === -1 && CODE_KEYS.has(norm)) c = col;
      else if (n === -1 && NAME_KEYS.has(norm)) n = col;
      else if (w === -1 && WEIGHT_KEYS.has(norm)) w = col;
      else if (img === -1 && IMAGE_KEYS.has(norm)) img = col;
    }
    if (n !== -1 || c !== -1) {
      headerIdx = i;
      codeCol = c;
      nameCol = n;
      weightCol = w;
      imageCol = img;
      break;
    }
  }

  // Fallback: assume positional columns [Código, Produto, Gramatura, Imagem]
  const startRow = headerIdx >= 0 ? headerIdx + 1 : 0;
  if (headerIdx === -1) {
    codeCol = 0;
    nameCol = 1;
    weightCol = 2;
    imageCol = 3;
  }

  const parsed: ImportedProductRow[] = [];
  for (let r = startRow; r < rows.length; r++) {
    const row = rows[r];
    if (!row) continue;
    const code = codeCol >= 0 ? String(row[codeCol] ?? "").trim() : "";
    const name = nameCol >= 0 ? String(row[nameCol] ?? "").trim() : "";
    const weight = weightCol >= 0 ? String(row[weightCol] ?? "").trim() : "";
    const image_url = imageCol >= 0 ? String(row[imageCol] ?? "").trim() : "";

    if (!name && !code) continue;
    parsed.push({
      code: code || String(parsed.length + 1).padStart(3, "0"),
      name: name || code,
      weight,
      image_url: /^https?:\/\//i.test(image_url) ? image_url : "",
    });
  }

  return parsed;
}

export async function parseExcelFile(file: File): Promise<ImportedProductRow[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const sheet = workbook.Sheets[firstSheetName];
  if (!sheet) return [];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "" });
  return parseProductRowsFromMatrix(matrix);
}

export function downloadExcelTemplate(supplierName = "Fornecedor") {
  const data = [
    ["Código", "Produto", "Gramatura", "URL da Imagem"],
    ["10421", "Linguiça Toscana Frescal", "5kg", ""],
    ["10422", "Peito de Frango Congelado", "1kg", ""],
    ["10423", "Presunto Cozido Peça", "3,5kg", ""],
  ];
  const sheet = XLSX.utils.aoa_to_sheet(data);
  sheet["!cols"] = [{ wch: 14 }, { wch: 36 }, { wch: 14 }, { wch: 42 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet, "Mix de Produtos");
  const safeName = supplierName.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 30);
  XLSX.writeFile(wb, `modelo-mix-${safeName}.xlsx`);
}