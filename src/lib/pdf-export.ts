import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  buildQuantityLookup,
  computeBranchTotal,
  computeGrandTotal,
  computeItemTotal,
  type MatrixBranchLink,
  type MatrixItem,
  type MatrixResponse,
} from "./round-math";

export interface RoundPdfPayload {
  title: string;
  supplierName: string;
  status: string;
  createdAt: string;
  closedAt: string | null;
  items: MatrixItem[];
  branchLinks: MatrixBranchLink[];
  responses: MatrixResponse[];
}

export function downloadRoundPdf(payload: RoundPdfPayload) {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const lookup = buildQuantityLookup(payload.responses);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text("NILO ATACADISTA — SUGESTÃO DE PEDIDO", 14, 15);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const statusLabel = payload.status === "closed" ? "Encerrada" : "Em aberto";
  const dateStr = new Date(payload.createdAt).toLocaleDateString("pt-BR");
  doc.text(
    `Fornecedor: ${payload.supplierName}   |   Rodada: ${payload.title}   |   Status: ${statusLabel}   |   Data: ${dateStr}`,
    14,
    22,
  );

  const respondedCount = payload.branchLinks.filter((b) => b.submitted_at).length;
  doc.setFontSize(9);
  doc.setTextColor(90, 98, 112);
  doc.text(
    `Filiais respondidas: ${respondedCount} de ${payload.branchLinks.length}   |   Quantidades em caixas (cx)`,
    14,
    27,
  );
  doc.setTextColor(20, 25, 35);

  const head = [
    [
      "Código Nilo",
      "Cód. fornecedor",
      "Produto",
      "Gramatura",
      ...payload.branchLinks.map((b) => b.branch_code || b.branch_name),
      "Total (cx)",
    ],
  ];

  const body = payload.items.map((item) => {
    const qtyCells = payload.branchLinks.map((link) => {
      const qty = lookup.get(`${item.id}:${link.id}`) ?? 0;
      return qty > 0 ? String(qty) : "-";
    });
    const total = computeItemTotal(item.id, payload.branchLinks, lookup);
    return [item.nilo_code || "-", item.supplier_code || "-", item.name, item.weight || "-", ...qtyCells, String(total)];
  });

  const foot = [
    [
      "",
      "",
      "TOTAL DE CAIXAS",
      "",
      ...payload.branchLinks.map((link) => String(computeBranchTotal(link.id, payload.items, lookup))),
      String(computeGrandTotal(payload.items, payload.branchLinks, lookup)),
    ],
  ];

  autoTable(doc, {
    startY: 32,
    head,
    body,
    foot,
    theme: "grid",
    styles: { fontSize: 8, cellPadding: 2, valign: "middle" },
    headStyles: { fillColor: [30, 72, 138], textColor: 255, fontStyle: "bold" },
    footStyles: { fillColor: [235, 241, 250], textColor: [20, 35, 60], fontStyle: "bold" },
    columnStyles: {
      0: { cellWidth: 20, fontStyle: "bold" },
      1: { cellWidth: 23, fontStyle: "bold" },
      2: { cellWidth: "auto" },
      3: { cellWidth: 19 },
    },
  });

  const safeTitle = `${payload.supplierName}-${payload.title}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .slice(0, 60);

  doc.save(`nilo-atacadista-${safeTitle}.pdf`);
}
