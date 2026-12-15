import { describe, expect, it } from "vitest";
import { isBranchSuggestionClosed } from "@/lib/branch-closure";

describe("encerramento individual da sugestão", () => {
  it("bloqueia apenas a loja encerrada enquanto as outras continuam abertas", () => {
    expect(isBranchSuggestionClosed("open", "2026-12-15T11:00:00Z")).toBe(true);
    expect(isBranchSuggestionClosed("open", null)).toBe(false);
  });
  it("permite novos envios ao reabrir a loja", () => {
    expect(isBranchSuggestionClosed("open", null)).toBe(false);
  });
  it("mantém o encerramento geral mesmo quando a loja não foi encerrada individualmente", () => {
    expect(isBranchSuggestionClosed("closed", null)).toBe(true);
  });
  it("reabrir a sugestão geral não reabre uma loja encerrada individualmente", () => {
    expect(isBranchSuggestionClosed("open", "2026-12-15T11:00:00Z")).toBe(true);
  });
});