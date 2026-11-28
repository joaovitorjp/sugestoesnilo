import * as XLSX from "xlsx";

export interface ImportedProductRow {
  nilo_code: string;
  supplier_code: string;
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

const NILO_CODE_KEYS = new Set([
  "codigonilo",
  "codnilo",
  "nilocode",
  "codigointerno",
  "codigorede",
  "codigoniloatacadista",
]);
const SUPPLIER_CODE_KEYS = new Set([
  "codigofornecedor",
  "codigodofornecedor",
  "codfornecedor",
  "suppliercode",
  "codigo",
  "cod",
  "sku",
  "ean",
  "referencia",
  "ref",
  "code",
]);
const NAME_KEYS = new Set(["produto", "nome", "descricao", "item", "name", "description"]);
const WEIGHT_KEYS = new Set(["gramatura", "peso", "embalagem", "unidade", "medida", "weight", "tam"]);
const IMAGE_KEYS = new Set(["imagem", "foto", "image", "imageurl", "url", "urlimagem", "linkfoto"]);

export function parseProductRowsFromMatrix(rows: unknown[][]): ImportedProductRow[] {
  if (rows.length === 0) return [];

  let headerIdx = -1;
  let niloCodeCol = -1;
  let supplierCodeCol = -1;
  let nameCol = -1;
  let weightCol = -1;
  let imageCol = -1;

  const scanLimit = Math.min(rows.length, 5);
  for (let i = 0; i < scanLimit; i++) {
    const row = rows[i];
    if (!row) continue;
    let nilo = -1;
    let supplier = -1;
    let name = -1;
    let weight = -1;
    let image = -1;
    for (let col = 0; col < row.length; col++) {
      const norm = normalizeHeader(row[col]);
      if (!norm) continue;
      if (nilo === -1 && NILO_CODE_KEYS.has(norm)) nilo = col;
      else if (supplier === -1 && SUPPLIER_CODE_KEYS.has(norm)) supplier = col;
      else if (name === -1 && NAME_KEYS.has(norm)) name = col;
      else if (weight === -1 && WEIGHT_KEYS.has(norm)) weight = col;
      else if (image === -1 && IMAGE_KEYS.has(norm)) image = col;
    }
    if (name !== -1 || supplier !== -1 || nilo !== -1) {
      headerIdx = i;
      niloCodeCol = nilo;
      supplierCodeCol = supplier;
      nameCol = name;
      weightCol = weight;
      imageCol = image;
      break;
    }
  }

  // Headerless sheets use [Código Nilo, Código Fornecedor, Produto, Gramatura, Imagem].
  const startRow = headerIdx >= 0 ? headerIdx + 1 : 0;
  if (headerIdx === -1) {
    niloCodeCol = 0;
    supplierCodeCol = 1;
    nameCol = 2;
    weightCol = 3;
    imageCol = 4;
  }

  const parsed: ImportedProductRow[] = [];
  for (let r = startRow; r < rows.length; r++) {
    const row = rows[r];
    if (!row) continue;
    const nilo_code = niloCodeCol >= 0 ? String(row[niloCodeCol] ?? "").trim() : "";
    const supplier_code = supplierCodeCol >= 0 ? String(row[supplierCodeCol] ?? "").trim() : "";
    const name = nameCol >= 0 ? String(row[nameCol] ?? "").trim() : "";
    const weight = weightCol >= 0 ? String(row[weightCol] ?? "").trim() : "";
    const image_url = imageCol >= 0 ? String(row[imageCol] ?? "").trim() : "";

    if (!name && !supplier_code && !nilo_code) continue;
    const fallbackCode = supplier_code || nilo_code || String(parsed.length + 1).padStart(3, "0");
    parsed.push({
      nilo_code,
      supplier_code: fallbackCode,
      name: name || supplier_code || nilo_code,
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
    ["Código Nilo", "Código do Fornecedor", "Produto", "Gramatura", "URL da Imagem"],
    ["10421", "SEA-900", "Linguiça Toscana Frescal", "5kg", ""],
    ["10422", "SEA-901", "Peito de Frango Congelado", "1kg", ""],
    ["10423", "SEA-902", "Presunto Cozido Peça", "3,5kg", ""],
  ];
  const sheet = XLSX.utils.aoa_to_sheet(data);
  sheet["!cols"] = [{ wch: 16 }, { wch: 24 }, { wch: 36 }, { wch: 14 }, { wch: 42 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, sheet, "Mix de Produtos");
  const safeName = supplierName.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 30);
  XLSX.writeFile(wb, `modelo-mix-${safeName}.xlsx`);
}
