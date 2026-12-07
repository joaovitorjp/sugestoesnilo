import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const toggleLockInputSchema = z.object({
  roundItemId: z.string().uuid(),
  locked: z.boolean(),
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
