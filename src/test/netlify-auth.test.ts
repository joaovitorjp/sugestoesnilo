import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("login social na Netlify", () => {
  it("encaminha o intermediário OAuth para a hospedagem Lovable", () => {
    const config = readFileSync("netlify.toml", "utf8");

    expect(config).toContain('from = "/~oauth/*"');
    expect(config).toContain(
      'to = "https://sugestoesnilo.lovable.app/~oauth/:splat"',
    );
    expect(config).toContain("status = 302");
    expect(config).toContain("force = true");
  });
});
