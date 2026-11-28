import * as XLSX from "xlsx";
import {
  buildQuantityLookup,
  computeBranchTotal,
  computeGrandTotal,
  computeItemTotal,
  type MatrixBranchLink,
  type MatrixItem,
  type MatrixResponse,
} from "./round-math";

export interface RoundExcelPayload {
  title: string;
  supplierName: string;
  status: string;
  createdAt: string;
  closedAt: string | null;
  items: MatrixItem[];
  branchLinks: MatrixBranchLink[];
  responses: MatrixResponse[];
}

export type ExcelCell = string | number;

export function buildConsolidatedRows(payload: RoundExcelPayload): ExcelCell[][] {
  const lookup = buildQuantityLookup(payload.responses);
  const header: ExcelCell[] = [
    "Código Nilo",
    "Código do fornecedor",
    "Produto",
    "Gramatura",
    ...payload.branchLinks.map((branch) => branch.branch_code || branch.branch_name),
    "Total (cx)",
  ];
  const rows = payload.items.map((item): ExcelCell[] => [
    item.nilo_code,
    item.supplier_code,
    item.name,
    item.weight,
    ...payload.branchLinks.map((branch) => lookup.get(`${item.id}:${branch.id}`) ?? 0),
    computeItemTotal(item.id, payload.branchLinks, lookup),
  ]);
  const totals: ExcelCell[] = [
    "",
    "",
    "TOTAL DE CAIXAS",
    "",
    ...payload.branchLinks.map((branch) => computeBranchTotal(branch.id, payload.items, lookup)),
    computeGrandTotal(payload.items, payload.branchLinks, lookup),
  ];
  return [header, ...rows, totals];
}

export function buildResponseRows(payload: RoundExcelPayload): ExcelCell[][] {
  const lookup = buildQuantityLookup(payload.responses);
  const header: ExcelCell[] = [
    "Filial",
    "Código da filial",
    "Responsável",
    "Enviado em",
    "Código Nilo",
    "Código do fornecedor",
    "Produto",
    "Gramatura",
    "Quantidade (cx)",
  ];
  const rows = payload.branchLinks.flatMap((branch) =>
    payload.items.map((item): ExcelCell[] => [
      branch.branch_name,
      branch.branch_code,
      branch.respondent_name,
      branch.submitted_at ? new Date(branch.submitted_at).toLocaleString("pt-BR") : "Não enviado",
      item.nilo_code,
      item.supplier_code,
      item.name,
      item.weight,
      lookup.get(`${item.id}:${branch.id}`) ?? 0,
    ]),
  );
  return [header, ...rows];
}

export function downloadRoundExcel(payload: RoundExcelPayload) {
  const workbook = XLSX.utils.book_new();
  const summary = XLSX.utils.aoa_to_sheet([
    ["Nilo Atacadista — Sugestão de Pedido"],
    ["Fornecedor", payload.supplierName],
    ["Rodada", payload.title],
    ["Status", payload.status === "closed" ? "Encerrada" : "Em aberto"],
    ["Criada em", new Date(payload.createdAt).toLocaleString("pt-BR")],
    ["Encerrada em", payload.closedAt ? new Date(payload.closedAt).toLocaleString("pt-BR") : "-"],
    ["Filiais respondidas", payload.branchLinks.filter((branch) => branch.submitted_at).length],
    ["Total de filiais", payload.branchLinks.length],
  ]);
  summary["!cols"] = [{ wch: 24 }, { wch: 48 }];

  const consolidated = XLSX.utils.aoa_to_sheet(buildConsolidatedRows(payload));
  consolidated["!cols"] = [
    { wch: 16 },
    { wch: 22 },
    { wch: 38 },
    { wch: 14 },
    ...payload.branchLinks.map(() => ({ wch: 14 })),
    { wch: 12 },
  ];
  consolidated["!autofilter"] = { ref: `A1:${XLSX.utils.encode_col(payload.branchLinks.length + 5)}1` };

  const responses = XLSX.utils.aoa_to_sheet(buildResponseRows(payload));
  responses["!cols"] = [
    { wch: 24 },
    { wch: 16 },
    { wch: 24 },
    { wch: 22 },
    { wch: 16 },
    { wch: 22 },
    { wch: 38 },
    { wch: 14 },
    { wch: 16 },
  ];

  XLSX.utils.book_append_sheet(workbook, summary, "Resumo");
  XLSX.utils.book_append_sheet(workbook, consolidated, "Consolidado");
  XLSX.utils.book_append_sheet(workbook, responses, "Respostas por filial");

  const safeTitle = `${payload.supplierName}-${payload.title}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .slice(0, 60);
  XLSX.writeFile(workbook, `nilo-atacadista-${safeTitle}.xlsx`);
}
