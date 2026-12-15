import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Database, Json } from "@/integrations/supabase/types";
import { branchSignatureSchema, type BranchSignature } from "@/lib/branch-signature";

const tokenSchema = z.object({
  token: z.string().min(10).max(128),
});

const submitSchema = z.object({
  token: z.string().min(10).max(128),
  respondentName: z.string().trim().max(120).optional().default(""),
  signature: branchSignatureSchema,
  quantities: z.array(
    z.object({
      roundItemId: z.string().uuid(),
      quantity: z.number().int().min(0).max(99999),
    }),
  ),
});

const publicFormSchema = z.object({
  branchLinkId: z.string().uuid(),
  branchClosedAt: z.string().nullable().optional().default(null),
  branchName: z.string(),
  branchCode: z.string(),
  submittedAt: z.string().nullable(),
  respondentName: z.string(),
  signature: branchSignatureSchema.nullable(),
  roundId: z.string().uuid(),
  roundTitle: z.string(),
  roundStatus: z.enum(["open", "closed"]),
  supplierName: z.string(),
  items: z.array(
    z.object({
      id: z.string().uuid(),
      niloCode: z.string(),
      supplierCode: z.string(),
      name: z.string(),
      weight: z.string(),
      imageUrl: z.string(),
      quantity: z.number().int(),
      priceLocked: z.boolean().optional().default(false),
      priceLockMessage: z.string().optional().default(""),
      priceLockCheaperSupplier: z.string().optional().default(""),
      priceLockCheaperCost: z.number().nullable().optional().default(null),
      priceLockItemCost: z.number().nullable().optional().default(null),
    }),
  ),
});

export interface PublicBranchFormData {
  branchLinkId: string;
  branchClosedAt: string | null;
  branchName: string;
  branchCode: string;
  submittedAt: string | null;
  respondentName: string;
  signature: BranchSignature | null;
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
    priceLocked: boolean;
    priceLockMessage: string;
    priceLockCheaperSupplier: string;
    priceLockCheaperCost: number | null;
    priceLockItemCost: number | null;
  }>;
}

function isOpaqueApiKey(value: string): boolean {
  return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}

async function createPublicBranchClient(url: string, key: string) {
  const { createClient } = await import("@supabase/supabase-js");
  return createClient<Database>(url, key, {
    global: {
      fetch: (input, init) => {
        const headers = new Headers(
          typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
        );
        if (init?.headers) new Headers(init.headers).forEach((value, name) => headers.set(name, value));
        if (isOpaqueApiKey(key) && headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}

export const getBranchFormByToken = createServerFn({ method: "GET" })
  .inputValidator((input: { token: string }) => tokenSchema.parse(input))
  .handler(async ({ data }): Promise<PublicBranchFormData | null> => {
    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) throw new Error("Configuração pública do banco de dados ausente.");
    const supabase = await createPublicBranchClient(url, key);
    const { data: rawForm, error } = await supabase.rpc("get_branch_form", { p_token: data.token });
    if (error) throw new Error("Não foi possível carregar o formulário da filial.");
    if (rawForm === null) return null;

    const parsed = publicFormSchema.safeParse(rawForm);
    if (!parsed.success) throw new Error("O formulário recebido é inválido.");
    const form = parsed.data;

    const hasStorageImages = form.items.some((item) => item.imageUrl.startsWith("storage:"));
    const storageClient =
      hasStorageImages && process.env["SUPABASE_SERVICE_ROLE_KEY"]
        ? (await import("@/integrations/supabase/client.server")).supabaseAdmin
        : null;

    const items = await Promise.all(
      form.items.map(async (item) => {
        let imageUrl = item.imageUrl;
        if (imageUrl.startsWith("storage:")) {
          if (storageClient) {
            const storagePath = imageUrl.slice("storage:".length);
            const { data: signed } = await storageClient.storage
              .from("product-images")
              .createSignedUrl(storagePath, 60 * 60 * 6);
            imageUrl = signed?.signedUrl ?? "";
          } else {
            imageUrl = "";
          }
        }
        return { ...item, imageUrl };
      }),
    );

    return { ...form, items };
  });

export const submitBranchFormByToken = createServerFn({ method: "POST" })
  .inputValidator((input: z.input<typeof submitSchema>) => submitSchema.parse(input))
  .handler(async ({ data }) => {
    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) throw new Error("Configuração pública do banco de dados ausente.");
    const supabase = await createPublicBranchClient(url, key);
    const { data: result, error } = await supabase.rpc("submit_branch_form", {
      p_token: data.token,
      p_respondent_name: data.respondentName,
      p_quantities: data.quantities as unknown as Json,
      p_signature: data.signature as Json,
    });

    if (error) {
      if (error.message.includes("Assinatura obrigatória")) {
        throw new Error("Assinatura obrigatória: assine antes de enviar.");
      }
      if (error.message.includes("Item travado")) {
        throw new Error(
          "Um ou mais itens estão travados por preço mais caro que outro fornecedor. Atualize a página.",
        );
      }
      if (error.message.includes("para esta loja")) {
        throw new Error("Esta sugestão foi encerrada pelo comprador para esta loja. Atualize a página para consultar a resposta.");
      }
      if (error.message.includes("encerrada")) {
        throw new Error("Esta sugestão já foi encerrada pelo comprador.");
      }
      if (error.message.includes("Link inválido")) {
        throw new Error("Link inválido ou não encontrado.");
      }
      throw new Error("Não foi possível salvar a sugestão da filial.");
    }

    const parsed = z.object({ ok: z.literal(true), submittedAt: z.string() }).safeParse(result);
    if (!parsed.success) throw new Error("Não foi possível confirmar o envio da filial.");
    return parsed.data;
  });
