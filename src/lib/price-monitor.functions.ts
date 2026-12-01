import { createServerFn } from "@tanstack/react-start";
import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  isExemptPriceMonitorSupplier,
  resolveCheaperMatches,
  type AiProposedPriceMatch,
  type MonitorCompetitorProduct,
  type MonitorTargetItem,
} from "@/lib/price-monitor";

const analyzeRoundInputSchema = z.object({
  roundId: z.string().uuid(),
});

const toggleLockInputSchema = z.object({
  roundItemId: z.string().uuid(),
  locked: z.boolean(),
});

const aiResponseSchema = z.object({
  matches: z.array(
    z.object({
      roundItemId: z.string().uuid(),
      competitorProductId: z.string().uuid(),
    }),
  ),
});

const AI_MATCHES_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["matches"],
  properties: {
    matches: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["roundItemId", "competitorProductId"],
        properties: {
          roundItemId: { type: "string" },
          competitorProductId: { type: "string" },
        },
      },
    },
  },
} as const;

export interface AnalyzeRoundPricesResult {
  exempt: boolean;
  supplierName: string;
  checkedCount: number;
  lockedCount: number;
  unlockedManualCount: number;
  message: string;
}

async function findMatchesWithAI(
  targets: MonitorTargetItem[],
  competitors: MonitorCompetitorProduct[],
): Promise<AiProposedPriceMatch[]> {
  const pricedTargets = targets.filter((t) => t.cost !== null && t.cost > 0);
  if (pricedTargets.length === 0 || competitors.length === 0) return [];

  const maxTargetCost = Math.max(...pricedTargets.map((t) => t.cost ?? 0));
  const eligibleCompetitors = competitors.filter(
    (c) => c.cost !== null && c.cost > 0 && c.cost < maxTargetCost,
  );
  if (eligibleCompetitors.length === 0) return [];

  const promptPayload = {
    targetItems: pricedTargets.map((t) => ({
      roundItemId: t.roundItemId,
      name: t.name,
      weight: t.weight,
      niloCode: t.niloCode,
      cost: t.cost,
    })),
    competitorProducts: eligibleCompetitors.map((c) => ({
      competitorProductId: c.productId,
      supplierName: c.supplierName,
      name: c.name,
      weight: c.weight,
      niloCode: c.niloCode,
      cost: c.cost,
    })),
  };

  const stream = await streamResponse({
    model: "openai/gpt-6-astra",
    instructions:
      "Você é um auditor de compras de supermercado atacadista (perecíveis). " +
      "Sua tarefa é identificar quais itens de `targetItems` correspondem ao MESMO produto em `competitorProducts` " +
      "com custo ESTRITAMENTE MENOR (`competitor.cost < target.cost`). " +
      "Regras obrigatórias:\n" +
      "1. Considere equivalente somente quando for o mesmo produto/corte, mesma apresentação relevante (ex.: IQF, congelado, resfriado, temperado, empanado) e mesma gramatura/unidade comparável (ex.: 1kg vs 1 kg).\n" +
      "2. Ignore diferenças de marca ou nome do fornecedor no texto do produto e pequenas abreviações (ex.: 'cx', 'cong', 'pct').\n" +
      "3. Se `niloCode` for preenchido e idêntico nos dois lados, considere forte indicativo de equivalência desde que o produto e peso sejam compatíveis.\n" +
      "4. Retorne APENAS pares onde `competitor.cost < target.cost`. Se houver vários mais baratos para o mesmo `roundItemId`, inclua o mais barato.\n" +
      "5. Em caso de dúvida (cortes diferentes ou pesos incompatíveis), NÃO pareie.",
    input: [
      {
        role: "user",
        content: `Compare os produtos abaixo e retorne o JSON com os pares equivalentes mais baratos:\n${JSON.stringify(promptPayload)}`,
      },
    ],
    text: {
      format: {
        type: "json_schema",
        name: "product_price_matches",
        strict: true,
        schema: AI_MATCHES_JSON_SCHEMA,
      },
    },
  });

  let collected = "";
  for await (const event of stream) {
    if (event.type === "response.output_text.delta" && typeof event.delta === "string") {
      collected += event.delta;
    }
  }

  if (!collected.trim()) return [];
  let jsonValue: unknown;
  try {
    jsonValue = JSON.parse(collected);
  } catch {
    return [];
  }

  const parsed = aiResponseSchema.safeParse(jsonValue);
  return parsed.success ? parsed.data.matches : [];
}

export const analyzeRoundPricesWithAI = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { roundId: string }) => analyzeRoundInputSchema.parse(input))
  .handler(async ({ data, context }): Promise<AnalyzeRoundPricesResult> => {
    const { supabase } = context;

    const { data: round, error: roundErr } = await supabase
      .from("suggestion_rounds")
      .select("id, supplier_id, suppliers(name)")
      .eq("id", data.roundId)
      .maybeSingle();
    if (roundErr) throw new Error("Não foi possível carregar a sugestão para monitoramento.");
    if (!round) throw new Error("Sugestão não encontrada.");

    const supObj = round.suppliers as unknown as { name: string } | null;
    const supplierName = supObj?.name ?? "Fornecedor";
    const nowIso = new Date().toISOString();

    const [itemsRes, allSuppliersRes, allProductsRes] = await Promise.all([
      supabase
        .from("round_items")
        .select("id, product_id, nilo_code, supplier_code, name, weight, price_unlocked_at")
        .eq("round_id", round.id),
      supabase.from("suppliers").select("id, name"),
      supabase
        .from("supplier_products")
        .select("id, supplier_id, nilo_code, supplier_code, name, weight, cost"),
    ]);

    if (itemsRes.error || allSuppliersRes.error || allProductsRes.error) {
      throw new Error("Não foi possível carregar os preços dos fornecedores.");
    }

    const roundItems = itemsRes.data ?? [];
    if (roundItems.length === 0) {
      return {
        exempt: isExemptPriceMonitorSupplier(supplierName),
        supplierName,
        checkedCount: 0,
        lockedCount: 0,
        unlockedManualCount: 0,
        message: "Nenhum item na sugestão para monitorar.",
      };
    }

    const supplierNameById = new Map<string, string>();
    for (const s of allSuppliersRes.data ?? []) {
      supplierNameById.set(s.id, s.name);
    }

    const allProducts = allProductsRes.data ?? [];
    const productById = new Map(allProducts.map((p) => [p.id, p]));
    const ownProducts = allProducts.filter((p) => p.supplier_id === round.supplier_id);

    const targets: MonitorTargetItem[] = roundItems.map((item) => {
      let cost: number | null = null;
      if (item.product_id) {
        cost = productById.get(item.product_id)?.cost ?? null;
      }
      if (cost === null) {
        const byCode = ownProducts.find(
          (p) =>
            (item.supplier_code && p.supplier_code === item.supplier_code) ||
            (item.nilo_code && p.nilo_code === item.nilo_code),
        );
        cost = byCode?.cost ?? null;
      }
      return {
        roundItemId: item.id,
        name: item.name,
        weight: item.weight,
        niloCode: item.nilo_code,
        cost: cost !== null ? Number(cost) : null,
        wasManuallyUnlocked: item.price_unlocked_at !== null,
      };
    });

    if (isExemptPriceMonitorSupplier(supplierName)) {
      await Promise.all(
        roundItems.map((item) =>
          supabase
            .from("round_items")
            .update({
              price_locked: false,
              price_lock_message: "",
              price_lock_cheaper_supplier: "",
              price_lock_cheaper_cost: null,
              price_lock_item_cost: targets.find((t) => t.roundItemId === item.id)?.cost ?? null,
              price_checked_at: nowIso,
            })
            .eq("id", item.id),
        ),
      );
      return {
        exempt: true,
        supplierName,
        checkedCount: roundItems.length,
        lockedCount: 0,
        unlockedManualCount: 0,
        message: `${supplierName} está na lista de exceções (Seara, Perdigão e Super Frango) e não sofre trava de preço.`,
      };
    }

    const competitors: MonitorCompetitorProduct[] = [];
    for (const p of allProducts) {
      if (p.supplier_id === round.supplier_id) continue;
      const otherName = supplierNameById.get(p.supplier_id) ?? "";
      if (!otherName || isExemptPriceMonitorSupplier(otherName)) continue;
      if (p.cost === null || Number(p.cost) <= 0) continue;
      competitors.push({
        productId: p.id,
        supplierId: p.supplier_id,
        supplierName: otherName,
        name: p.name,
        weight: p.weight,
        niloCode: p.nilo_code,
        cost: Number(p.cost),
      });
    }

    let proposedMatches: AiProposedPriceMatch[] = [];
    try {
      proposedMatches = await findMatchesWithAI(targets, competitors);
    } catch (err) {
      if (err instanceof GatewayError) {
        if (err.code === "payment_required") {
          throw new Error("Créditos de IA esgotados para executar o monitoramento de preços.");
        }
        if (err.code === "rate_limited") {
          throw new Error("Limite temporário da IA atingido. Tente analisar novamente em instantes.");
        }
        throw new Error("Não foi possível concluir a análise de preços pela IA agora.");
      }
      throw err;
    }

    const decisions = resolveCheaperMatches({
      targetSupplierId: round.supplier_id,
      targetSupplierName: supplierName,
      targets,
      competitors,
      proposedMatches,
    });

    await Promise.all(
      decisions.map((decision) =>
        supabase
          .from("round_items")
          .update({
            price_locked: decision.priceLocked,
            price_lock_message: decision.priceLockMessage,
            price_lock_cheaper_supplier: decision.priceLockCheaperSupplier,
            price_lock_cheaper_cost: decision.priceLockCheaperCost,
            price_lock_item_cost: decision.priceLockItemCost,
            price_checked_at: nowIso,
          })
          .eq("id", decision.roundItemId),
      ),
    );

    const lockedCount = decisions.filter((d) => d.priceLocked).length;
    const unlockedManualCount = decisions.filter((d) => d.cheaperFound && !d.priceLocked).length;

    const message =
      lockedCount > 0
        ? `IA travou ${lockedCount} ${lockedCount === 1 ? "item mais caro" : "itens mais caros"} que outro fornecedor.`
        : unlockedManualCount > 0
          ? `Nenhum novo bloqueio (${unlockedManualCount} ${unlockedManualCount === 1 ? "item segue" : "itens seguem"} destravados manualmente).`
          : "Nenhum item desta sugestão está mais caro que outro fornecedor monitorado.";

    return {
      exempt: false,
      supplierName,
      checkedCount: decisions.length,
      lockedCount,
      unlockedManualCount,
      message,
    };
  });

export const toggleRoundItemPriceLock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { roundItemId: string; locked: boolean }) =>
    toggleLockInputSchema.parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { error } = await supabase
      .from("round_items")
      .update({
        price_locked: data.locked,
        price_unlocked_at: data.locked ? null : new Date().toISOString(),
      })
      .eq("id", data.roundItemId);
    if (error) {
      throw new Error("Não foi possível atualizar a trava de preço do item.");
    }
    return { ok: true as const, locked: data.locked };
  });