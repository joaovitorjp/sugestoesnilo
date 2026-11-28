import { describe, expect, it } from "vitest";
import { normalizeAppOrigin, sanitizeNextPath } from "@/lib/auth-flow";

describe("fluxo de autenticação externa", () => {
  it("usa o domínio externo configurado sem barra final", () => {
    expect(normalizeAppOrigin("https://compras.niloexemplo.com.br/")).toBe(
      "https://compras.niloexemplo.com.br",
    );
  });

  it("mantém um destino interno após o login", () => {
    expect(sanitizeNextPath("/sugestoes/123?aba=grade")).toBe("/sugestoes/123?aba=grade");
  });

  it("bloqueia retorno para um endereço externo", () => {
    expect(sanitizeNextPath("https://exemplo.com/roubo")).toBe("/painel");
    expect(sanitizeNextPath("//exemplo.com/roubo")).toBe("/painel");
  });
});
