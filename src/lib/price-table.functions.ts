import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { Database, Json } from "@/integrations/supabase/types";
import { MAX_PRODUCT_COST } from "@/lib/price-format";

const tokenSchema = z.object({
  token: z.string().min(10).max(128),
});

const submitPriceSchema = z.object({
  token: z.string().min(10).max(128),
  respondentName: z.string().trim().max(120).optional().default(""),
  prices: z.array(
    z.object({
      productId: z.string().uuid(),
      cost: z.number().min(0).max(MAX_PRODUCT_COST).nullable(),
    }),
  ),
});

const publicPriceFormSchema = z.object({
  linkId: z.string().uuid(),
  supplierId: z.string().uuid(),
  supplierName: z.string(),
  repName: z.string(),
  isActive: z.boolean(),
  respondentName: z.string(),
  lastSubmittedAt: z.string().nullable(),
  items: z.array(
    z.object({
      id: z.string().uuid(),
      niloCode: z.string(),
      supplierCode: z.string(),
      name: z.string(),
      weight: z.string(),
      imageUrl: z.string(),
      cost: z.number().nullable(),
      costUpdatedAt: z.string().nullable(),
    }),
  ),
});

export type PublicSupplierPriceFormData = z.infer<typeof publicPriceFormSchema>;

function isOpaqueApiKey(value: string): boolean {
  return value.startsWith("sb_publishable_") || value.startsWith("sb_secret_");
}

async function createPublicPriceClient(url: string, key: string) {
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

export const getSupplierPriceFormByToken = createServerFn({ method: "GET" })
  .inputValidator((input: { token: string }) => tokenSchema.parse(input))
  .handler(async ({ data }): Promise<PublicSupplierPriceFormData | null> => {
    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) throw new Error("Configuração pública do banco de dados ausente.");

    const supabase = await createPublicPriceClient(url, key);
    const { data: rawForm, error } = await supabase.rpc("get_supplier_price_form", {
      p_token: data.token,
    });
    if (error) throw new Error("Não foi possível carregar a tabela de preços do fornecedor.");
    if (rawForm === null) return null;

    const parsed = publicPriceFormSchema.safeParse(rawForm);
    if (!parsed.success) throw new Error("Os dados da tabela de preços são inválidos.");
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

export const submitSupplierPriceFormByToken = createServerFn({ method: "POST" })
  .inputValidator((input: z.input<typeof submitPriceSchema>) => submitPriceSchema.parse(input))
  .handler(async ({ data }) => {
    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) throw new Error("Configuração pública do banco de dados ausente.");

    const supabase = await createPublicPriceClient(url, key);
    const { data: result, error } = await supabase.rpc("submit_supplier_price_form", {
      p_token: data.token,
      p_respondent_name: data.respondentName,
      p_prices: data.prices as unknown as Json,
    });

    if (error) {
      if (error.message.includes("pausado")) {
        throw new Error("Este link de atualização de preços está pausado pelo comprador.");
      }
      if (error.message.includes("Link inválido")) {
        throw new Error("Link inválido ou não encontrado.");
      }
      if (error.message.includes("limite")) {
        throw new Error("Um dos custos informados está fora do limite permitido.");
      }
      throw new Error("Não foi possível salvar os custos dos produtos.");
    }

    const parsed = z
      .object({
        ok: z.literal(true),
        submittedAt: z.string(),
        updatedCount: z.number().int(),
      })
      .safeParse(result);
    if (!parsed.success) throw new Error("Não foi possível confirmar a atualização de preços.");
    return parsed.data;
  });