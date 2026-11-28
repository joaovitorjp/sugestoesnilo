import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { parseBranchSignature } from "./branch-signature";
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

export function createRoundPdf(payload: RoundPdfPayload) {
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

  appendRoundSignatures(doc, payload);
  return doc;
}

export function appendRoundSignatures(doc: jsPDF, payload: RoundPdfPayload) {
  const submitted = payload.branchLinks.filter((link) => link.submitted_at);
  if (!submitted.length) return;
  submitted.forEach((link, index) => {
    if (index % 6 === 0) {
      doc.addPage();
      doc.setFont("helvetica", "bold");
      doc.setFontSize(15);
      doc.setTextColor(20, 25, 35);
      doc.text("NILO ATACADISTA — ASSINATURAS DAS FILIAIS", 14, 15);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.text(doc.splitTextToSize(`${payload.supplierName} · ${payload.title}`, 265), 14, 23);
    }
    const x = 14 + (index % 2) * 138;
    const y = 40 + Math.floor((index % 6) / 2) * 54;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    const branchLabel = `${link.branch_code ? `${link.branch_code} · ` : ""}${link.branch_name}`;
    doc.text(doc.splitTextToSize(branchLabel, 124).slice(0, 2), x, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(doc.splitTextToSize(link.respondent_name || "Responsável da filial", 124).slice(0, 1), x, y + 9);
    const signature = parseBranchSignature(link.signature);
    if (signature) {
      doc.setDrawColor(20, 25, 35);
      doc.setLineWidth(0.35);
      const points = signature.strokes.flat();
      const minX = Math.min(...points.map((point) => point.x));
      const minY = Math.min(...points.map((point) => point.y));
      const width = Math.max(...points.map((point) => point.x)) - minX;
      const height = Math.max(...points.map((point) => point.y)) - minY;
      const aspectRatio = signature.aspectRatio ?? 2.5;
      const scale = Math.min(124 / Math.max(width * aspectRatio, 0.001), 30 / Math.max(height, 0.001));
      for (const stroke of signature.strokes) {
        for (let pointIndex = 1; pointIndex < stroke.length; pointIndex++) {
          const previous = stroke[pointIndex - 1];
          const point = stroke[pointIndex];
          if (!previous || !point) continue;
          doc.line(x + (previous.x - minX) * aspectRatio * scale, y + 12 + (previous.y - minY) * scale, x + (point.x - minX) * aspectRatio * scale, y + 12 + (point.y - minY) * scale);
        }
      }
    } else {
      doc.text("Resposta anterior sem assinatura registrada", x, y + 28);
    }
    doc.text(link.submitted_at ? new Date(link.submitted_at).toLocaleString("pt-BR") : "", x, y + 47);
  });
}

export function downloadRoundPdf(payload: RoundPdfPayload) {
  const doc = createRoundPdf(payload);

  const safeTitle = `${payload.supplierName}-${payload.title}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .slice(0, 60);

  doc.save(`nilo-atacadista-${safeTitle}.pdf`);
}
