import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  Columns3,
  Filter,
  ExternalLink,
  FileDown,
  FileSpreadsheet,
  Lock,
  MessageCircle,
  Plus,
  Radio,
  Trash2,
  Unlock,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ProductThumb } from "@/components/ProductThumb";
import { ProductImageField } from "@/components/ProductImageField";
import { supabase } from "@/integrations/supabase/client";
import {
  buildCostLookup,
  buildQuantityLookup,
  computeBranchTotal,
  computeGrandTotal,
  computeItemTotal,
  parseBoxQuantity,
  resolveItemCost,
  type MatrixBranchLink,
  type MatrixItem,
  type MatrixResponse,
  type SupplierCostRow,
} from "@/lib/round-math";
import { formatBrazilianCurrency } from "@/lib/price-format";
import { downloadRoundPdf } from "@/lib/pdf-export";
import { downloadRoundExcel } from "@/lib/excel-export";
import {
  buildAllBranchesWhatsAppMessage,
  buildBranchWhatsAppMessage,
  buildWhatsAppUrl,
  formatBrazilianPhone,
} from "@/lib/whatsapp-share";
import { toggleRoundItemPriceLock } from "@/lib/price-lock.functions";

export const Route = createFileRoute("/_authenticated/sugestoes/$roundId")({
  head: () => ({
    meta: [
      { title: "Grade de Sugestão — Nilo Atacadista" },
      {
        name: "description",
        content: "Grade consolidada lado a lado com quantidades em caixas de cada filial.",
      },
      { property: "og:title", content: "Grade de Sugestão — Nilo Atacadista" },
      {
        property: "og:description",
        content: "Grade consolidada lado a lado com quantidades em caixas de cada filial.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RoundMatrixPage,
});

interface RoundDetailData {
  round: {
    id: string;
    title: string;
    status: "open" | "closed";
    created_at: string;
    closed_at: string | null;
    supplier_id: string;
    supplierName: string;
    supplierRepName: string;
    supplierWhatsapp: string;
  };
  products: SupplierCostRow[];
  items: Array<
    MatrixItem & {
      product_id: string | null;
      sort_order: number;
      price_locked: boolean;
      price_lock_message: string;
      price_lock_cheaper_supplier: string;
      price_lock_cheaper_cost: number | null;
      price_lock_item_cost: number | null;
      price_unlocked_at: string | null;
    }
  >;
  branchLinks: MatrixBranchLink[];
  responses: MatrixResponse[];
}

function RoundMatrixPage() {
  const { roundId } = Route.useParams();
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const togglePriceLockFn = useServerFn(toggleRoundItemPriceLock);

  const [hiddenBranchIds, setHiddenBranchIds] = useState<Set<string>>(new Set());
  const [onlyWithQty, setOnlyWithQty] = useState(false);
  const [branchToClose, setBranchToClose] = useState<MatrixBranchLink | null>(null);
  const [addItemOpen, setAddItemOpen] = useState(false);
  const [newNiloCode, setNewNiloCode] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newWeight, setNewWeight] = useState("");
  const [newImage, setNewImage] = useState("");
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { data, isLoading } = useQuery<RoundDetailData | null>({
    queryKey: ["round-detail", roundId],
    queryFn: async () => {
      const { data: round, error } = await supabase
        .from("suggestion_rounds")
        .select("id, title, status, created_at, closed_at, supplier_id, suppliers(name, rep_name, whatsapp)")
        .eq("id", roundId)
        .maybeSingle();
      if (error) throw error;
      if (!round) return null;

      const [itemsRes, linksRes, responsesRes, branchesRes, productsRes] = await Promise.all([
        supabase
          .from("round_items")
          .select(
            "id, product_id, nilo_code, supplier_code, name, weight, image_url, sort_order, price_locked, price_lock_message, price_lock_cheaper_supplier, price_lock_cheaper_cost, price_lock_item_cost, price_unlocked_at",
          )
          .eq("round_id", roundId)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true }),
        supabase
          .from("round_branch_links")
          .select("id, branch_id, branch_name, branch_code, token, submitted_at, closed_at, respondent_name, signature")
          .eq("round_id", roundId),
        supabase
          .from("round_responses")
          .select("round_item_id, branch_link_id, quantity")
          .eq("round_id", roundId),
        supabase.from("branches").select("id, sort_order"),
        supabase
          .from("supplier_products")
          .select("id, code, supplier_code, cost, cost_updated_at")
          .eq("supplier_id", round.supplier_id),
      ]);

      const branchOrder = new Map<string, number>();
      for (const b of branchesRes.data ?? []) {
        branchOrder.set(b.id, b.sort_order);
      }
      const sortedLinks = [...(linksRes.data ?? [])].sort(
        (a, b) => (branchOrder.get(a.branch_id) ?? 999) - (branchOrder.get(b.branch_id) ?? 999),
      );

      const supObj = round.suppliers as unknown as {
        name: string;
        rep_name: string;
        whatsapp: string;
      } | null;
      return {
        round: {
          id: round.id,
          title: round.title,
          status: round.status === "closed" ? "closed" : "open",
          created_at: round.created_at,
          closed_at: round.closed_at,
          supplier_id: round.supplier_id,
          supplierName: supObj?.name ?? "Fornecedor",
          supplierRepName: supObj?.rep_name ?? "",
          supplierWhatsapp: supObj?.whatsapp ?? "",
        },
        items: itemsRes.data ?? [],
        products: productsRes.data ?? [],
        branchLinks: sortedLinks,
        responses: responsesRes.data ?? [],
      };
    },
  });

  // Atualização em tempo real quando qualquer filial envia ou atualiza quantidades
  useEffect(() => {
    const scheduleRefresh = () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ["round-detail", roundId] });
        queryClient.invalidateQueries({ queryKey: ["suggestion-rounds"] });
      }, 300);
    };

    const channel = supabase
      .channel(`round-${roundId}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "round_responses", filter: `round_id=eq.${roundId}` },
        scheduleRefresh,
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "round_branch_links", filter: `round_id=eq.${roundId}` },
        scheduleRefresh,
      )
      .subscribe();

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      supabase.removeChannel(channel);
    };
  }, [queryClient, roundId]);

  // Atualiza a coluna de preço quando o fornecedor envia novos custos
  const supplierId = data?.round.supplier_id;
  useEffect(() => {
    if (!supplierId) return;
    const channel = supabase
      .channel(`supplier-prices-${supplierId}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "supplier_products",
          filter: `supplier_id=eq.${supplierId}`,
        },
        () => queryClient.invalidateQueries({ queryKey: ["round-detail", roundId] }),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient, roundId, supplierId]);

  const lookup = useMemo(() => buildQuantityLookup(data?.responses ?? []), [data?.responses]);
  const costLookup = useMemo(() => buildCostLookup(data?.products ?? []), [data?.products]);

  const toggleItemLockMutation = useMutation({
    mutationFn: async (vars: { roundItemId: string; locked: boolean; itemName: string }) => {
      await togglePriceLockFn({
        data: { roundItemId: vars.roundItemId, locked: vars.locked },
      });
      return vars;
    },
    onSuccess: (vars) => {
      queryClient.invalidateQueries({ queryKey: ["round-detail", roundId] });
      toast.success(
        vars.locked
          ? `"${vars.itemName}" travado novamente nas sugestões.`
          : `"${vars.itemName}" destravado para preenchimento nas filiais.`,
      );
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Erro ao alterar trava do item.");
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async (nextStatus: "open" | "closed") => {
      const { error } = await supabase
        .from("suggestion_rounds")
        .update({
          status: nextStatus,
          closed_at: nextStatus === "closed" ? new Date().toISOString() : null,
        })
        .eq("id", roundId);
      if (error) throw error;
    },
    onSuccess: (_, nextStatus) => {
      queryClient.invalidateQueries({ queryKey: ["round-detail", roundId] });
      queryClient.invalidateQueries({ queryKey: ["suggestion-rounds"] });
      toast.success(nextStatus === "closed" ? "Sugestão encerrada." : "Sugestão reaberta.");
    },
  });

  const toggleBranchStatusMutation = useMutation({
    mutationFn: async ({ link, closed }: { link: MatrixBranchLink; closed: boolean }) => {
      const { data: updated, error } = await supabase
        .from("round_branch_links")
        .update({ closed_at: closed ? new Date().toISOString() : null })
        .eq("id", link.id)
        .eq("round_id", roundId)
        .select("id")
        .single();
      if (error) throw error;
      if (!updated) throw new Error("Não foi possível alterar o encerramento da loja.");
    },
    onSuccess: (_, { link, closed }) => {
      queryClient.invalidateQueries({ queryKey: ["round-detail", roundId] });
      queryClient.invalidateQueries({ queryKey: ["suggestion-rounds"] });
      setBranchToClose(null);
      toast.success(`Sugestão de ${link.branch_name} ${closed ? "encerrada" : "reaberta"}.`);
    },
    onError: () => toast.error("Não foi possível alterar o encerramento da loja. Tente novamente."),
  });

  const addItemMutation = useMutation({
    mutationFn: async () => {
      const code = newCode.trim();
      const niloCode = newNiloCode.trim();
      const name = newName.trim();
      if (!code || !name) throw new Error("Informe o código do fornecedor e o nome do produto.");
      const nextOrder =
        data && data.items.length > 0 ? Math.max(...data.items.map((i) => i.sort_order)) + 1 : 0;
      const { error } = await supabase.from("round_items").insert({
        round_id: roundId,
        user_id: user.id,
        code,
        nilo_code: niloCode,
        supplier_code: code,
        name,
        weight: newWeight.trim(),
        image_url: newImage.trim(),
        sort_order: nextOrder,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["round-detail", roundId] });
      setAddItemOpen(false);
      setNewNiloCode("");
      setNewCode("");
      setNewName("");
      setNewWeight("");
      setNewImage("");
      toast.success("Item incluído na sugestão.");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao incluir item."),
  });

  const copyItemMutation = useMutation({
    mutationFn: async (item: MatrixItem & { sort_order: number }) => {
      const nextOrder =
        data && data.items.length > 0 ? Math.max(...data.items.map((i) => i.sort_order)) + 1 : 0;
      const { error } = await supabase.from("round_items").insert({
        round_id: roundId,
        user_id: user.id,
        code: `${item.supplier_code}-COPIA`,
        nilo_code: item.nilo_code,
        supplier_code: `${item.supplier_code}-COPIA`,
        name: `${item.name} (cópia)`,
        weight: item.weight,
        image_url: item.image_url,
        sort_order: nextOrder,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["round-detail", roundId] });
      toast.success("Item copiado.");
    },
  });

  const deleteItemMutation = useMutation({
    mutationFn: async (itemId: string) => {
      const { error } = await supabase.from("round_items").delete().eq("id", itemId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["round-detail", roundId] });
      toast.success("Item removido da sugestão.");
    },
  });

  const updateCellMutation = useMutation({
    mutationFn: async (vars: { itemId: string; branchLinkId: string; quantity: number }) => {
      const { error } = await supabase.from("round_responses").upsert(
        {
          round_id: roundId,
          round_item_id: vars.itemId,
          branch_link_id: vars.branchLinkId,
          user_id: user.id,
          quantity: vars.quantity,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "round_item_id,branch_link_id" },
      );
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["round-detail", roundId] });
    },
  });

  const copyRoundMutation = useMutation({
    mutationFn: async () => {
      if (!data) throw new Error("Rodada não carregada.");
      const { data: newRound, error } = await supabase
        .from("suggestion_rounds")
        .insert({
          user_id: user.id,
          supplier_id: data.round.supplier_id,
          title: `${data.round.title} (Cópia)`,
          status: "open",
        })
        .select("id")
        .single();
      if (error) throw error;

      if (data.items.length > 0) {
        await supabase.from("round_items").insert(
          data.items.map((i) => ({
            round_id: newRound.id,
            user_id: user.id,
            code: i.supplier_code,
            nilo_code: i.nilo_code,
            supplier_code: i.supplier_code,
            name: i.name,
            weight: i.weight,
            image_url: i.image_url,
            sort_order: i.sort_order,
          })),
        );
      }
      if (data.branchLinks.length > 0) {
        await supabase.from("round_branch_links").insert(
          data.branchLinks.map((l) => ({
            round_id: newRound.id,
            branch_id: l.branch_id,
            user_id: user.id,
            branch_name: l.branch_name,
            branch_code: l.branch_code,
          })),
        );
      }
      return newRound.id as string;
    },
    onSuccess: (newId) => {
      queryClient.invalidateQueries({ queryKey: ["suggestion-rounds"] });
      toast.success("Nova cópia criada com links novos.");
      navigate({ to: "/sugestoes/$roundId", params: { roundId: newId } });
    },
  });

  function copyBranchUrl(link: MatrixBranchLink) {
    const url = `${window.location.origin}/p/${link.token}`;
    navigator.clipboard.writeText(url);
    toast.success(`Link da filial "${link.branch_name}" copiado!`);
  }

  function shareBranchWhatsApp(link: MatrixBranchLink) {
    if (!data) return;
    const { round } = data;
    const linkUrl = `${window.location.origin}/p/${link.token}`;
    const message = buildBranchWhatsAppMessage({
      supplierName: round.supplierName,
      repName: round.supplierRepName,
      roundTitle: round.title,
      branchName: link.branch_name,
      branchCode: link.branch_code,
      createdAt: round.created_at,
      linkUrl,
    });
    const waUrl = buildWhatsAppUrl(round.supplierWhatsapp, message);
    window.open(waUrl, "_blank", "noopener,noreferrer");
    if (!round.supplierWhatsapp) {
      toast.info("WhatsApp aberto para escolher o contato. Você pode salvar o número em Fornecedores.");
    }
  }

  function shareAllBranchesWhatsApp() {
    if (!data || data.branchLinks.length === 0) return;
    const { round, branchLinks } = data;
    const message = buildAllBranchesWhatsAppMessage({
      supplierName: round.supplierName,
      repName: round.supplierRepName,
      roundTitle: round.title,
      createdAt: round.created_at,
      branches: branchLinks.map((link) => ({
        branchName: link.branch_name,
        branchCode: link.branch_code,
        linkUrl: `${window.location.origin}/p/${link.token}`,
      })),
    });
    const waUrl = buildWhatsAppUrl(round.supplierWhatsapp, message);
    window.open(waUrl, "_blank", "noopener,noreferrer");
    if (!round.supplierWhatsapp) {
      toast.info("WhatsApp aberto para escolher o contato. Você pode salvar o número em Fornecedores.");
    }
  }

  if (isLoading) {
    return <p className="py-10 text-sm text-muted-foreground">Carregando grade da sugestão...</p>;
  }

  if (!data) {
    return (
      <div className="space-y-3 py-10 text-center">
        <p className="text-sm text-muted-foreground">Sugestão não encontrada.</p>
        <Button variant="outline" asChild>
          <Link to="/painel">Voltar às sugestões</Link>
        </Button>
      </div>
    );
  }

  const { round, items, branchLinks, responses } = data;
  const isOpen = round.status === "open";
  const lockedItemsCount = items.filter((item) => item.price_locked).length;
  const grandTotal = computeGrandTotal(items, branchLinks, lookup);
  const visibleLinks = branchLinks.filter((link) => !hiddenBranchIds.has(link.id));
  const itemsWithQtyCount = items.filter(
    (item) => computeItemTotal(item.id, branchLinks, lookup) > 0,
  ).length;
  const visibleItems = onlyWithQty
    ? items.filter((item) => computeItemTotal(item.id, branchLinks, lookup) > 0)
    : items;
  const toggleBranch = (id: string, visible: boolean) =>
    setHiddenBranchIds((prev) => {
      const next = new Set(prev);
      if (visible) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <section className="space-y-5">
      {/* Cabeçalho da rodada */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <Link
            to="/painel"
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar para sugestões
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold text-foreground sm:text-2xl">{round.title}</h1>
            <Badge variant={isOpen ? "default" : "secondary"}>
              {isOpen ? "Em aberto" : "Encerrada"}
            </Badge>
            {isOpen && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
                <Radio className="h-3.5 w-3.5 animate-pulse" />
                Tempo real
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Fornecedor: <strong className="text-foreground">{round.supplierName}</strong> · Criada em{" "}
            {new Date(round.created_at).toLocaleDateString("pt-BR")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setAddItemOpen(true)}>
            <Plus className="mr-1.5 h-4 w-4" />
            Incluir Item
          </Button>
          <Button variant="outline" size="sm" onClick={() => copyRoundMutation.mutate()}>
            <Copy className="mr-1.5 h-4 w-4" />
            Copiar Sugestão
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              downloadRoundPdf({
                title: round.title,
                supplierName: round.supplierName,
                status: round.status,
                createdAt: round.created_at,
                closedAt: round.closed_at,
                items,
                branchLinks,
                responses,
              })
            }
          >
            <FileDown className="mr-1.5 h-4 w-4" />
            Baixar PDF
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              downloadRoundExcel({
                title: round.title,
                supplierName: round.supplierName,
                status: round.status,
                createdAt: round.created_at,
                closedAt: round.closed_at,
                items,
                branchLinks,
                responses,
              })
            }
          >
            <FileSpreadsheet className="mr-1.5 h-4 w-4" />
            Baixar Excel
          </Button>
          <Button
            variant={isOpen ? "destructive" : "default"}
            size="sm"
            disabled={toggleStatusMutation.isPending}
            onClick={() => toggleStatusMutation.mutate(isOpen ? "closed" : "open")}
          >
            {isOpen ? (
              <>
                <Lock className="mr-1.5 h-4 w-4" />
                Encerrar Sugestão
              </>
            ) : (
              <>
                <Unlock className="mr-1.5 h-4 w-4" />
                Reabrir Sugestão
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Status das travas manuais */}
      {lockedItemsCount > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 px-4 py-2.5 text-xs text-foreground">
          <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
          <span>
            <strong>
              {lockedItemsCount} {lockedItemsCount === 1 ? "item travado" : "itens travados"}
            </strong>{" "}
            manualmente. As filiais não podem sugerir quantidades nestes itens até você clicar em{" "}
            <strong>Destravar</strong> abaixo.
          </span>
        </div>
      )}

      {/* Links por Filial */}
      <div className="rounded-lg border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Links de preenchimento por filial ({branchLinks.filter((l) => l.submitted_at).length}/
              {branchLinks.length} responderam)
            </h2>
            <p className="text-xs text-muted-foreground">
              {round.supplierWhatsapp ? (
                <>WhatsApp do fornecedor: {formatBrazilianPhone(round.supplierWhatsapp)}</>
              ) : (
                <>
                  Nenhum WhatsApp cadastrado para {round.supplierName}.{" "}
                  <Link to="/fornecedores" className="underline hover:text-foreground">
                    Cadastrar contato
                  </Link>
                </>
              )}
            </p>
          </div>
          {branchLinks.length > 0 && (
            <Button variant="outline" size="sm" onClick={shareAllBranchesWhatsApp}>
              <MessageCircle className="mr-1.5 h-4 w-4 text-success" />
              Enviar todos no WhatsApp
            </Button>
          )}
        </div>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {branchLinks.map((link) => {
            const responded = Boolean(link.submitted_at);
            return (
              <div
                key={link.id}
                className={`flex items-center justify-between gap-2 rounded-md border px-3 py-2 ${
                  responded ? "border-success/40 bg-success/5" : "border-border bg-surface-subtle"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    {responded ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" />
                    ) : (
                      <Clock className="h-3.5 w-3.5 shrink-0 text-warning" />
                    )}
                    <p className="truncate text-xs font-semibold text-foreground">
                      {link.branch_name}
                    </p>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    {responded
                      ? `${link.respondent_name || "Enviada"} · ${new Date(
                          link.submitted_at!,
                        ).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
                      : "Aguardando preenchimento"}
                  </p>
                  {(!isOpen || link.closed_at) && (
                    <p className="mt-1 text-[11px] font-medium text-muted-foreground">Encerrada</p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7 w-7 text-success hover:text-success"
                    title="Compartilhar no WhatsApp"
                    aria-label={`Compartilhar link de ${link.branch_name} no WhatsApp`}
                    onClick={() => shareBranchWhatsApp(link)}
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-7 w-7"
                    title="Copiar link da filial"
                    aria-label={`Copiar link de ${link.branch_name}`}
                    onClick={() => copyBranchUrl(link)}
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    title="Abrir formulário da filial"
                    asChild
                  >
                    <a href={`/p/${link.token}`} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <Dialog open={Boolean(branchToClose)} onOpenChange={(open) => {
        if (!open && !toggleBranchStatusMutation.isPending) setBranchToClose(null);
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Encerrar sugestão de {branchToClose?.branch_name}?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Esta loja não poderá enviar ou alterar sua sugestão. As quantidades e a assinatura
            registradas serão mantidas, e as demais lojas continuarão em aberto. Você poderá reabrir esta loja depois.
          </p>
          <DialogFooter>
            <Button variant="outline" disabled={toggleBranchStatusMutation.isPending} onClick={() => setBranchToClose(null)}>Cancelar</Button>
            <Button disabled={toggleBranchStatusMutation.isPending} onClick={() => {
              if (branchToClose) toggleBranchStatusMutation.mutate({ link: branchToClose, closed: true });
            }}>{toggleBranchStatusMutation.isPending ? "Encerrando..." : "Encerrar loja"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Grade Lado a Lado */}
      {branchLinks.length > 0 && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            variant={onlyWithQty ? "default" : "outline"}
            size="sm"
            aria-pressed={onlyWithQty}
            onClick={() => setOnlyWithQty((v) => !v)}
          >
            <Filter className="h-4 w-4" />
            {onlyWithQty
              ? `Só com quantidade (${itemsWithQtyCount}/${items.length})`
              : "Exibir só itens com quantidade"}
          </Button>
          {hiddenBranchIds.size > 0 && (
            <span className="text-xs text-muted-foreground">
              {hiddenBranchIds.size} loja(s) oculta(s) — totais consideram todas as lojas
            </span>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Columns3 className="h-4 w-4" />
                Lojas visíveis ({visibleLinks.length}/{branchLinks.length})
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-h-80 w-64 overflow-y-auto">
              <DropdownMenuLabel>Mostrar colunas das lojas</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {branchLinks.map((link) => (
                <DropdownMenuCheckboxItem
                  key={link.id}
                  checked={!hiddenBranchIds.has(link.id)}
                  onCheckedChange={(checked) => toggleBranch(link.id, checked === true)}
                  onSelect={(e) => e.preventDefault()}
                >
                  {link.branch_code ? `${link.branch_code} · ` : ""}
                  {link.branch_name}
                </DropdownMenuCheckboxItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setHiddenBranchIds(new Set())}>
                Mostrar todas
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle">
              <TableHead className="w-12">Foto</TableHead>
              <TableHead className="w-24">Código Nilo</TableHead>
              <TableHead className="w-28">Cód. fornecedor</TableHead>
              <TableHead className="min-w-48">Produto</TableHead>
              <TableHead className="w-24">Gramatura</TableHead>
              <TableHead className="w-28 text-right">Preço fornecedor</TableHead>
              {visibleLinks.map((link) => (
                <TableHead key={link.id} className="min-w-20 text-center">
                  <span className="block font-semibold text-foreground">
                    {link.branch_code || link.branch_name}
                  </span>
                  {link.branch_code && (
                    <span className="block max-w-24 truncate text-[10px] font-normal text-muted-foreground">
                      {link.branch_name}
                    </span>
                  )}
                  <span className="mt-1 block text-[10px] font-normal text-muted-foreground">
                    {!isOpen || link.closed_at ? "Encerrada" : "Em aberto"}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="mt-1 h-8 px-2 text-xs"
                    aria-label={`${link.closed_at ? "Reabrir" : "Encerrar"} sugestão de ${link.branch_name}`}
                    disabled={!isOpen || toggleBranchStatusMutation.isPending}
                    title={!isOpen ? "Reabra a sugestão geral para alterar uma loja" : undefined}
                    onClick={() => link.closed_at
                      ? toggleBranchStatusMutation.mutate({ link, closed: false })
                      : setBranchToClose(link)}
                  >
                    {link.closed_at ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                    {link.closed_at ? "Reabrir" : "Encerrar"}
                  </Button>
                </TableHead>
              ))}
              <TableHead className="w-24 bg-accent/50 text-center font-bold text-foreground">
                Total (cx)
              </TableHead>
              <TableHead className="w-20 text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={visibleLinks.length + 8}
                  className="py-10 text-center text-sm text-muted-foreground"
                >
                  Nenhum item nesta sugestão. Clique em &ldquo;Incluir Item&rdquo; para adicionar.
                </TableCell>
              </TableRow>
            ) : visibleItems.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={visibleLinks.length + 8}
                  className="py-10 text-center text-sm text-muted-foreground"
                >
                  Nenhum item com quantidade sugerida ainda.
                </TableCell>
              </TableRow>
            ) : (
              visibleItems.map((item) => {
                const rowTotal = computeItemTotal(item.id, branchLinks, lookup);
                const cost = resolveItemCost(item, costLookup);
                return (
                  <TableRow key={item.id} className={item.price_locked ? "bg-warning/5" : undefined}>
                    <TableCell>
                      <ProductThumb src={item.image_url} alt={item.name} size="sm" />
                    </TableCell>
                    <TableCell className="font-mono text-xs font-semibold">
                      {item.nilo_code || "-"}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-semibold">
                      {item.supplier_code}
                    </TableCell>
                    <TableCell className="font-medium text-foreground">
                      <div>{item.name}</div>
                      {item.price_locked ? (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className="border-warning/50 bg-warning/15 text-[11px] font-medium text-foreground"
                          >
                            <Lock className="mr-1 h-3 w-3 text-warning" />
                            {item.price_lock_message || "Travado manualmente"}
                          </Badge>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-6 px-2 text-[11px]"
                            disabled={toggleItemLockMutation.isPending}
                            onClick={() =>
                              toggleItemLockMutation.mutate({
                                roundItemId: item.id,
                                locked: false,
                                itemName: item.name,
                              })
                            }
                          >
                            <Unlock className="mr-1 h-3 w-3" />
                            Destravar
                          </Button>
                        </div>
                      ) : (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {item.price_lock_message && (
                            <span className="text-[11px] text-muted-foreground">
                              Destravado manualmente · {item.price_lock_message}
                            </span>
                          )}
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-5 px-1.5 text-[11px]"
                            disabled={toggleItemLockMutation.isPending}
                            onClick={() =>
                              toggleItemLockMutation.mutate({
                                roundItemId: item.id,
                                locked: true,
                                itemName: item.name,
                              })
                            }
                          >
                            <Lock className="mr-1 h-3 w-3" />
                            Travar
                          </Button>
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {item.weight || "-"}
                    </TableCell>
                    <TableCell
                      className="text-right font-mono text-xs font-semibold tabular-nums text-foreground"
                      title={
                        cost?.updatedAt
                          ? `Atualizado em ${new Date(cost.updatedAt).toLocaleString("pt-BR")}`
                          : "Preço ainda não informado pelo fornecedor"
                      }
                    >
                      {formatBrazilianCurrency(cost?.cost ?? null)}
                    </TableCell>
                    {visibleLinks.map((link) => {
                      const qty = lookup.get(`${item.id}:${link.id}`) ?? 0;
                      return (
                        <TableCell key={link.id} className="p-1.5 text-center">
                          <EditableQtyCell
                            value={qty}
                            label={`${item.name} — ${link.branch_name}`}
                            onCommit={(nextQty) => {
                              if (nextQty !== qty) {
                                updateCellMutation.mutate({
                                  itemId: item.id,
                                  branchLinkId: link.id,
                                  quantity: nextQty,
                                });
                              }
                            }}
                          />
                        </TableCell>
                      );
                    })}
                    <TableCell className="bg-accent/40 text-center font-mono text-sm font-bold tabular-nums text-foreground">
                      {rowTotal}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-0.5">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          title="Copiar item"
                          aria-label={`Copiar ${item.name}`}
                          onClick={() => copyItemMutation.mutate(item)}
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive hover:text-destructive"
                          title="Excluir item"
                          aria-label={`Excluir ${item.name}`}
                          onClick={() => deleteItemMutation.mutate(item.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
          {items.length > 0 && (
            <TableFooter>
              <TableRow>
                <TableCell colSpan={6} className="font-bold text-foreground">
                  TOTAL POR FILIAL (CAIXAS)
                </TableCell>
                {visibleLinks.map((link) => (
                  <TableCell
                    key={link.id}
                    className="text-center font-mono text-sm font-bold tabular-nums text-foreground"
                  >
                    {computeBranchTotal(link.id, items, lookup)}
                  </TableCell>
                ))}
                <TableCell className="bg-primary text-center font-mono text-sm font-bold tabular-nums text-primary-foreground">
                  {grandTotal}
                </TableCell>
                <TableCell />
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </div>

      {/* Dialog Incluir Item na Rodada */}
      <Dialog open={addItemOpen} onOpenChange={setAddItemOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Incluir Item nesta Sugestão</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addItemMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="ri-nilo-code">Código Nilo (opcional)</Label>
                <Input
                  id="ri-nilo-code"
                  value={newNiloCode}
                  onChange={(e) => setNewNiloCode(e.target.value)}
                  placeholder="10421"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ri-code">Código do fornecedor</Label>
                <Input
                  id="ri-code"
                  required
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  placeholder="SEA-900"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ri-weight">Gramatura</Label>
              <Input
                id="ri-weight"
                value={newWeight}
                onChange={(e) => setNewWeight(e.target.value)}
                placeholder="5kg"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ri-name">Nome do Produto</Label>
              <Input
                id="ri-name"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex.: Peito de Frango Congelado"
              />
            </div>
            <ProductImageField
              value={newImage}
              alt={newName || "Produto"}
              onChange={setNewImage}
              disabled={addItemMutation.isPending}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddItemOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={addItemMutation.isPending}>
                Incluir
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function EditableQtyCell({
  value,
  label,
  onCommit,
}: {
  value: number;
  label: string;
  onCommit: (next: number) => void;
}) {
  const [draft, setDraft] = useState(value > 0 ? String(value) : "");

  useEffect(() => {
    setDraft(value > 0 ? String(value) : "");
  }, [value]);

  function commit() {
    const parsed = parseBoxQuantity(draft);
    if (parsed === null) {
      setDraft(value > 0 ? String(value) : "");
      return;
    }
    onCommit(parsed);
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={label}
      value={draft}
      placeholder="-"
      onChange={(e) => {
        if (e.target.value === "" || /^\d{0,5}$/.test(e.target.value)) {
          setDraft(e.target.value);
        }
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.currentTarget.blur();
        }
      }}
      className={`h-8 w-16 rounded border px-1.5 text-center font-mono text-sm tabular-nums transition-colors focus:border-primary focus:outline-none ${
        value > 0
          ? "border-primary/30 bg-primary/5 font-semibold text-foreground"
          : "border-transparent bg-transparent text-muted-foreground hover:border-border"
      }`}
    />
  );
}