import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, Link2, MessageCircle, Pause, Play, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import {
  buildPriceTableWhatsAppMessage,
  buildWhatsAppUrl,
  formatBrazilianPhone,
} from "@/lib/whatsapp-share";

interface SupplierInfo {
  id: string;
  name: string;
  rep_name: string;
  whatsapp: string;
}

interface PriceLinkRow {
  id: string;
  supplier_id: string;
  token: string;
  is_active: boolean;
  respondent_name: string;
  last_submitted_at: string | null;
  created_at: string;
}

export function SupplierPriceLinkDialog({
  open,
  onOpenChange,
  supplier,
  userId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  supplier: SupplierInfo | null;
  userId: string;
}) {
  const queryClient = useQueryClient();

  const { data: priceLink = null, isLoading } = useQuery({
    queryKey: ["supplier-price-link", supplier?.id],
    enabled: open && Boolean(supplier?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("supplier_price_links")
        .select("id, supplier_id, token, is_active, respondent_name, last_submitted_at, created_at")
        .eq("supplier_id", supplier!.id)
        .maybeSingle();
      if (error) throw error;
      return data as PriceLinkRow | null;
    },
  });

  const createLinkMutation = useMutation({
    mutationFn: async () => {
      if (!supplier) throw new Error("Fornecedor não selecionado.");
      const { error } = await supabase.from("supplier_price_links").insert({
        user_id: userId,
        supplier_id: supplier.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["supplier-price-link", supplier?.id] });
      toast.success("Link de tabela de preços gerado.");
    },
    onError: () => toast.error("Não foi possível gerar o link."),
  });

  const toggleActiveMutation = useMutation({
    mutationFn: async (nextActive: boolean) => {
      if (!priceLink) return;
      const { error } = await supabase
        .from("supplier_price_links")
        .update({ is_active: nextActive })
        .eq("id", priceLink.id);
      if (error) throw error;
    },
    onSuccess: (_, nextActive) => {
      queryClient.invalidateQueries({ queryKey: ["supplier-price-link", supplier?.id] });
      toast.success(nextActive ? "Link reativado para o fornecedor." : "Link pausado.");
    },
    onError: () => toast.error("Não foi possível alterar o status do link."),
  });

  const regenerateTokenMutation = useMutation({
    mutationFn: async () => {
      if (!priceLink) return;
      const nextToken = crypto.randomUUID().replace(/-/g, "");
      const { error } = await supabase
        .from("supplier_price_links")
        .update({ token: nextToken, is_active: true })
        .eq("id", priceLink.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["supplier-price-link", supplier?.id] });
      toast.success("Novo link gerado. O endereço anterior foi invalidado.");
    },
    onError: () => toast.error("Não foi possível gerar um novo link."),
  });

  const linkUrl =
    priceLink && typeof window !== "undefined"
      ? `${window.location.origin}/precos/${priceLink.token}`
      : "";

  async function handleCopy() {
    if (!linkUrl) return;
    try {
      await navigator.clipboard.writeText(linkUrl);
      toast.success("Link copiado para a área de transferência.");
    } catch {
      toast.error("Não foi possível copiar o link.");
    }
  }

  function handleWhatsApp() {
    if (!supplier || !linkUrl) return;
    const message = buildPriceTableWhatsAppMessage({
      supplierName: supplier.name,
      repName: supplier.rep_name,
      linkUrl,
    });
    const url = buildWhatsAppUrl(supplier.whatsapp, message);
    window.open(url, "_blank", "noopener,noreferrer");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Tabela de Preços · {supplier?.name}</DialogTitle>
          <DialogDescription>
            Envie este link para o fornecedor atualizar os custos dos produtos cadastrados. As
            alterações salvas por ele aparecem automaticamente no mix.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <p className="py-4 text-sm text-muted-foreground">Carregando link...</p>
        ) : !priceLink ? (
          <div className="space-y-3 rounded-lg border border-dashed border-border bg-muted/30 p-5 text-center">
            <p className="text-sm text-muted-foreground">
              Este fornecedor ainda não possui um link de atualização de tabela de preços.
            </p>
            <Button
              onClick={() => createLinkMutation.mutate()}
              disabled={createLinkMutation.isPending}
            >
              <Link2 className="mr-1.5 h-4 w-4" />
              {createLinkMutation.isPending ? "Gerando..." : "Gerar Link de Preços"}
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground">
                Status:{" "}
                <span className={priceLink.is_active ? "text-success" : "text-muted-foreground"}>
                  {priceLink.is_active ? "Ativo (aceitando atualizações)" : "Pausado"}
                </span>
              </span>
              {priceLink.last_submitted_at && (
                <span className="text-muted-foreground">
                  Último envio: {new Date(priceLink.last_submitted_at).toLocaleString("pt-BR")}
                  {priceLink.respondent_name ? ` (${priceLink.respondent_name})` : ""}
                </span>
              )}
            </div>

            <div className="flex gap-2">
              <Input readOnly value={linkUrl} aria-label="Link da tabela de preços" className="font-mono text-xs" />
              <Button type="button" variant="outline" size="icon" onClick={handleCopy} title="Copiar link" aria-label="Copiar link">
                <Copy className="h-4 w-4" />
              </Button>
              <Button type="button" variant="outline" size="icon" asChild title="Abrir página" aria-label="Abrir página">
                <a href={linkUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4" />
                </a>
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" onClick={handleWhatsApp}>
                <MessageCircle className="mr-1.5 h-4 w-4" />
                {supplier?.whatsapp
                  ? `Enviar no WhatsApp (${formatBrazilianPhone(supplier.whatsapp)})`
                  : "Enviar no WhatsApp"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={toggleActiveMutation.isPending}
                onClick={() => toggleActiveMutation.mutate(!priceLink.is_active)}
              >
                {priceLink.is_active ? (
                  <>
                    <Pause className="mr-1.5 h-4 w-4" />
                    Pausar link
                  </>
                ) : (
                  <>
                    <Play className="mr-1.5 h-4 w-4" />
                    Reativar link
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={regenerateTokenMutation.isPending}
                onClick={() => regenerateTokenMutation.mutate()}
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                Gerar novo link
              </Button>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}