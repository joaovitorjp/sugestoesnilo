import { describe, expect, it, vi } from "vitest";
import { jsPDF } from "jspdf";
import { branchSignatureSchema, parseBranchSignature } from "@/lib/branch-signature";
import { appendRoundSignatures, createRoundPdf, type RoundPdfPayload } from "@/lib/pdf-export";

const signature = { strokes: [[{ x: 0.1, y: 0.2 }, { x: 0.4, y: 0.3 }, { x: 0.6, y: 0.2 }]] };
const payload: RoundPdfPayload = {
  title: "Semana 48", supplierName: "Seara", status: "open", createdAt: "2026-11-28T10:00:00Z", closedAt: null,
  items: [], responses: [],
  branchLinks: [{ id: "link-1", branch_id: "branch-1", branch_name: "Filial Centro", branch_code: "01", token: "token", submitted_at: "2026-11-28T11:00:00Z", respondent_name: "Carlos", signature }],
};

describe("assinatura obrigatória da filial", () => {
  it("recusa envio sem assinatura", () => {
    expect(branchSignatureSchema.safeParse(undefined).success).toBe(false);
    expect(parseBranchSignature(null)).toBeNull();
  });
  it("recusa campo em branco e pontos sem traço", () => {
    expect(parseBranchSignature({ strokes: [] })).toBeNull();
    expect(parseBranchSignature({ strokes: [[{ x: 0.2, y: 0.2 }, { x: 0.2, y: 0.2 }]] })).toBeNull();
  });
  it("aceita assinatura desenhada e preserva seus traços", () => {
    expect(parseBranchSignature(signature)).toEqual(signature);
  });
  it("recusa coordenadas fora do campo", () => {
    expect(parseBranchSignature({ strokes: [[{ x: -1, y: 0 }, { x: 1, y: 0.5 }]] })).toBeNull();
  });
  it("inclui o desenho com os dados da filial e do responsável no PDF", () => {
    const doc = new jsPDF({ orientation: "landscape" });
    const line = vi.spyOn(doc, "line");
    const text = vi.spyOn(doc, "text");
    appendRoundSignatures(doc, payload);
    expect(line).toHaveBeenCalledTimes(2);
    expect(line.mock.calls[0]?.[0]).toBe(14);
    expect(line.mock.calls[0]?.[1]).toBe(52);
    expect(line.mock.calls[0]?.[2]).toBeCloseTo(88.4);
    expect(line.mock.calls[0]?.[3]).toBeCloseTo(61.92);
    expect(text).toHaveBeenCalledWith(["01 · Filial Centro"], 14, 40);
    expect(text).toHaveBeenCalledWith(["Carlos"], 14, 49);
  });
  it("acrescenta as assinaturas ao PDF consolidado baixado pelo comprador", () => {
    expect(createRoundPdf(payload).getNumberOfPages()).toBe(2);
  });
  it("preserva a proporção da assinatura feita em uma tela de celular", () => {
    const doc = new jsPDF();
    const line = vi.spyOn(doc, "line");
    appendRoundSignatures(doc, { ...payload, branchLinks: payload.branchLinks.map((link) => ({ ...link, signature: { aspectRatio: 1, strokes: [[{ x: 0.1, y: 0.1 }, { x: 0.3, y: 0.3 }]] } })) });
    expect(line).toHaveBeenCalledWith(14, 52, 44, 82);
  });
  it("preserva respostas antigas sem inventar uma assinatura", () => {
    const doc = new jsPDF();
    const line = vi.spyOn(doc, "line");
    appendRoundSignatures(doc, { ...payload, branchLinks: payload.branchLinks.map((link) => ({ ...link, signature: null })) });
    expect(line).not.toHaveBeenCalled();
  });
  it("distribui sete assinaturas em duas páginas sem sobrepor a grade", () => {
    const doc = new jsPDF({ orientation: "landscape" });
    appendRoundSignatures(doc, { ...payload, branchLinks: Array.from({ length: 7 }, (_, index) => ({ id: `link-${index}`, branch_id: `branch-${index}`, branch_name: `Filial ${index}`, branch_code: String(index), token: "token", submitted_at: "2026-11-28T11:00:00Z", respondent_name: "Carlos", signature })) });
    expect(doc.getNumberOfPages()).toBe(3);
  });
});