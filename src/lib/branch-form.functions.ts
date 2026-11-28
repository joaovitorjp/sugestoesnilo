import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const tokenSchema = z.object({
  token: z.string().min(10).max(128),
});

const submitSchema = z.object({
  token: z.string().min(10).max(128),
  respondentName: z.string().trim().max(120).optional().default(""),
  quantities: z.array(
    z.object({
      roundItemId: z.string().uuid(),
      quantity: z.number().int().min(0).max(99999),
    }),
  ),
});

export interface PublicBranchFormData {
  branchLinkId: string;
  branchName: string;
  branchCode: string;
  submittedAt: string | null;
  respondentName: string;
  roundId: string;
  roundTitle: string;
  roundStatus: "open" | "closed";
  supplierName: string;
  items: Array<{
    id: string;
    niloCode: string;
    supplierCode: string;
    name: string;
    weight: string;
    imageUrl: string;
    quantity: number;
  }>;
}

export const getBranchFormByToken = createServerFn({ method: "GET" })
  .inputValidator((input: { token: string }) => tokenSchema.parse(input))
  .handler(async ({ data }): Promise<PublicBranchFormData | null> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: link, error: linkErr } = await supabaseAdmin
      .from("round_branch_links")
      .select("id, round_id, branch_name, branch_code, submitted_at, respondent_name")
      .eq("token", data.token)
      .maybeSingle();

    if (linkErr || !link) return null;

    const { data: round, error: roundErr } = await supabaseAdmin
      .from("suggestion_rounds")
      .select("id, title, status, supplier_id")
      .eq("id", link.round_id)
      .maybeSingle();

    if (roundErr || !round) return null;

    const [supplierRes, itemsRes, responsesRes] = await Promise.all([
      supabaseAdmin.from("suppliers").select("name").eq("id", round.supplier_id).maybeSingle(),
      supabaseAdmin
        .from("round_items")
        .select("id, nilo_code, supplier_code, name, weight, image_url, sort_order")
        .eq("round_id", round.id)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabaseAdmin
        .from("round_responses")
        .select("round_item_id, quantity")
        .eq("branch_link_id", link.id),
    ]);

    const qtyByItem = new Map<string, number>();
    for (const r of responsesRes.data ?? []) {
      qtyByItem.set(r.round_item_id, r.quantity);
    }

    const rawItems = itemsRes.data ?? [];
    const items = await Promise.all(
      rawItems.map(async (item) => {
        let imageUrl = item.image_url || "";
        if (imageUrl.startsWith("storage:")) {
          const storagePath = imageUrl.slice("storage:".length);
          const { data: signed } = await supabaseAdmin.storage
            .from("product-images")
            .createSignedUrl(storagePath, 60 * 60 * 6);
          imageUrl = signed?.signedUrl ?? "";
        }
        return {
          id: item.id,
          niloCode: item.nilo_code,
          supplierCode: item.supplier_code,
          name: item.name,
          weight: item.weight,
          imageUrl,
          quantity: qtyByItem.get(item.id) ?? 0,
        };
      }),
    );

    return {
      branchLinkId: link.id,
      branchName: link.branch_name,
      branchCode: link.branch_code,
      submittedAt: link.submitted_at,
      respondentName: link.respondent_name,
      roundId: round.id,
      roundTitle: round.title,
      roundStatus: round.status === "closed" ? "closed" : "open",
      supplierName: supplierRes.data?.name ?? "Fornecedor",
      items,
    };
  });

export const submitBranchFormByToken = createServerFn({ method: "POST" })
  .inputValidator((input: z.input<typeof submitSchema>) => submitSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: link, error: linkErr } = await supabaseAdmin
      .from("round_branch_links")
      .select("id, round_id, user_id")
      .eq("token", data.token)
      .maybeSingle();

    if (linkErr || !link) {
      throw new Error("Link inválido ou não encontrado.");
    }

    const { data: round, error: roundErr } = await supabaseAdmin
      .from("suggestion_rounds")
      .select("id, status")
      .eq("id", link.round_id)
      .maybeSingle();

    if (roundErr || !round) {
      throw new Error("Sugestão não encontrada.");
    }

    if (round.status !== "open") {
      throw new Error("Esta sugestão já foi encerrada pelo comprador.");
    }

    const { data: validItems } = await supabaseAdmin
      .from("round_items")
      .select("id")
      .eq("round_id", round.id);

    const validItemIds = new Set((validItems ?? []).map((i) => i.id));
    const now = new Date().toISOString();

    const upsertRows = data.quantities
      .filter((entry) => validItemIds.has(entry.roundItemId))
      .map((entry) => ({
        round_id: round.id,
        round_item_id: entry.roundItemId,
        branch_link_id: link.id,
        user_id: link.user_id,
        quantity: entry.quantity,
        updated_at: now,
      }));

    if (upsertRows.length > 0) {
      const { error: upsertErr } = await supabaseAdmin
        .from("round_responses")
        .upsert(upsertRows, { onConflict: "round_item_id,branch_link_id" });
      if (upsertErr) throw new Error("Não foi possível salvar as quantidades.");
    }

    const { error: updateLinkErr } = await supabaseAdmin
      .from("round_branch_links")
      .update({
        submitted_at: now,
        respondent_name: data.respondentName,
      })
      .eq("id", link.id);

    if (updateLinkErr) throw new Error("Não foi possível registrar o envio da filial.");

    return { ok: true, submittedAt: now };
  });