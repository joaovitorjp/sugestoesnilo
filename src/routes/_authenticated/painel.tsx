import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Copy, FileDown, FileSpreadsheet, Lock, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { downloadRoundPdf } from "@/lib/pdf-export";
import { downloadRoundExcel } from "@/lib/excel-export";

export const Route = createFileRoute("/_authenticated/painel")({
  head: () => ({
    meta: [
      { title: "Sugestões de Pedido — Nilo Atacadista" },
      {
        name: "description",
        content: "Acompanhe sugestões em aberto e histórico de pedidos por fornecedor no Nilo Atacadista.",
      },
      { property: "og:title", content: "Sugestões de Pedido — Nilo Atacadista" },
      {
        property: "og:description",
        content: "Acompanhe sugestões em aberto e histórico de pedidos por fornecedor no Nilo Atacadista.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RoundsListPage,
});

interface RoundSummary {
  id: string;
  title: string;
  status: "open" | "closed";
  created_at: string;
  closed_at: string | null;
  supplier_id: string;
  suppliers: { name: string } | null;
  round_branch_links: Array<{ id: string; submitted_at: string | null }>;
  round_responses: Array<{ quantity: number }>;
}

function RoundsListPage() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "closed">("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [supplierId, setSupplierId] = useState("");
  const [title, setTitle] = useState("");
  const [selectedBranches, setSelectedBranches] = useState<string[]>([]);

  const { data: suppliers = [] } = useQuery({
    queryKey: ["suppliers"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("suppliers")
        .select("id, name")
        .order("name", { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  const { data: branches = [] } = useQuery({
    queryKey: ["branches"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("branches")
        .select("id, name, code, sort_order")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  const { data: rounds = [], isLoading } = useQuery({
    queryKey: ["suggestion-rounds"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("suggestion_rounds")
        .select(
          "id, title, status, created_at, closed_at, supplier_id, suppliers(name), round_branch_links(id, submitted_at), round_responses(quantity)",
        )
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as unknown as RoundSummary[];
    },
  });

  function openCreateDialog() {
    if (suppliers.length === 0) {
      toast.error("Cadastre pelo menos um fornecedor e seus produtos primeiro.");
      navigate({ to: "/fornecedores" });
      return;
    }
    if (branches.length === 0) {
      toast.error("Cadastre pelo menos uma filial primeiro.");
      navigate({ to: "/filiais" });
      return;
    }
    const firstSup = suppliers[0]!;
    setSupplierId(firstSup.id);
    const today = new Date().toLocaleDateString("pt-BR");
    setTitle(`${firstSup.name} — ${today}`);
    setSelectedBranches(branches.map((b) => b.id));
    setCreateOpen(true);
  }

  const createRoundMutation = useMutation({
    mutationFn: async () => {
      if (!supplierId) throw new Error("Selecione um fornecedor.");
      const cleanTitle = title.trim();
      if (!cleanTitle) throw new Error("Informe um título para a sugestão.");
      if (selectedBranches.length === 0) throw new Error("Selecione ao menos uma filial.");

      const { data: products, error: prodErr } = await supabase
        .from("supplier_products")
        .select("id, code, nilo_code, supplier_code, name, weight, image_url, sort_order")
        .eq("supplier_id", supplierId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });
      if (prodErr) throw prodErr;

      const { data: round, error: roundErr } = await supabase
        .from("suggestion_rounds")
        .insert({
          user_id: user.id,
          supplier_id: supplierId,
          title: cleanTitle,
          status: "open",
        })
        .select("id")
        .single();
      if (roundErr) throw roundErr;

      if (products && products.length > 0) {
        const { error: itemsErr } = await supabase.from("round_items").insert(
          products.map((p, idx) => ({
            round_id: round.id,
            user_id: user.id,
            product_id: p.id,
            code: p.supplier_code,
            nilo_code: p.nilo_code,
            supplier_code: p.supplier_code,
            name: p.name,
            weight: p.weight,
            image_url: p.image_url,
            sort_order: idx,
          })),
        );
        if (itemsErr) throw itemsErr;
      }

      const chosen = branches.filter((b) => selectedBranches.includes(b.id));
      const { error: linksErr } = await supabase.from("round_branch_links").insert(
        chosen.map((b) => ({
          round_id: round.id,
          branch_id: b.id,
          user_id: user.id,
          branch_name: b.name,
          branch_code: b.code,
        })),
      );
      if (linksErr) throw linksErr;

      return round.id as string;
    },
    onSuccess: (roundId) => {
      queryClient.invalidateQueries({ queryKey: ["suggestion-rounds"] });
      setCreateOpen(false);
      toast.success("Sugestão criada! Os links das filiais estão prontos.");
      navigate({ to: "/sugestoes/$roundId", params: { roundId } });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao criar sugestão."),
  });

  const closeRoundMutation = useMutation({
    mutationFn: async (roundId: string) => {
      const { error } = await supabase
        .from("suggestion_rounds")
        .update({ status: "closed", closed_at: new Date().toISOString() })
        .eq("id", roundId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["suggestion-rounds"] });
      toast.success("Sugestão encerrada.");
    },
  });

  const copyRoundMutation = useMutation({
    mutationFn: async (source: RoundSummary) => {
      const [itemsRes, linksRes] = await Promise.all([
        supabase
          .from("round_items")
          .select("product_id, code, nilo_code, supplier_code, name, weight, image_url, sort_order")
          .eq("round_id", source.id)
          .order("sort_order", { ascending: true }),
        supabase
          .from("round_branch_links")
          .select("branch_id, branch_name, branch_code")
          .eq("round_id", source.id),
      ]);

      const { data: newRound, error } = await supabase
        .from("suggestion_rounds")
        .insert({
          user_id: user.id,
          supplier_id: source.supplier_id,
          title: `${source.title} (Cópia)`,
          status: "open",
        })
        .select("id")
        .single();
      if (error) throw error;

      if (itemsRes.data && itemsRes.data.length > 0) {
        await supabase.from("round_items").insert(
          itemsRes.data.map((i) => ({
            round_id: newRound.id,
            user_id: user.id,
            product_id: i.product_id,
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

      if (linksRes.data && linksRes.data.length > 0) {
        await supabase.from("round_branch_links").insert(
          linksRes.data.map((l) => ({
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
    onSuccess: (roundId) => {
      queryClient.invalidateQueries({ queryKey: ["suggestion-rounds"] });
      toast.success("Sugestão copiada com novos links para as filiais.");
      navigate({ to: "/sugestoes/$roundId", params: { roundId } });
    },
    onError: () => toast.error("Não foi possível copiar a sugestão."),
  });

  const deleteRoundMutation = useMutation({
    mutationFn: async (roundId: string) => {
      const { error } = await supabase.from("suggestion_rounds").delete().eq("id", roundId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["suggestion-rounds"] });
      toast.success("Sugestão excluída.");
    },
  });

  async function getRoundExportPayload(round: RoundSummary) {
    const [itemsRes, linksRes, responsesRes] = await Promise.all([
      supabase
        .from("round_items")
        .select("id, nilo_code, supplier_code, name, weight, image_url")
        .eq("round_id", round.id)
        .order("sort_order", { ascending: true }),
      supabase
        .from("round_branch_links")
        .select("id, branch_id, branch_name, branch_code, token, submitted_at, respondent_name, signature")
        .eq("round_id", round.id),
      supabase
        .from("round_responses")
        .select("round_item_id, branch_link_id, quantity")
        .eq("round_id", round.id),
    ]);
    const firstError = itemsRes.error ?? linksRes.error ?? responsesRes.error;
    if (firstError) throw firstError;
    return {
      title: round.title,
      supplierName: round.suppliers?.name ?? "Fornecedor",
      status: round.status,
      createdAt: round.created_at,
      closedAt: round.closed_at,
      items: itemsRes.data ?? [],
      branchLinks: linksRes.data ?? [],
      responses: responsesRes.data ?? [],
    };
  }

  async function handleQuickExport(round: RoundSummary, format: "pdf" | "excel") {
    try {
      const payload = await getRoundExportPayload(round);
      if (format === "pdf") downloadRoundPdf(payload);
      else downloadRoundExcel(payload);
    } catch {
      toast.error("Não foi possível preparar o download. Tente novamente.");
    }
  }

  const filtered = rounds.filter((r) => (statusFilter === "all" ? true : r.status === statusFilter));

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-foreground sm:text-2xl">Sugestões de Pedido</h1>
          <p className="text-sm text-muted-foreground">
            Acompanhe as rodadas em aberto, gere links por filial e consulte o histórico.
          </p>
        </div>
        <Button onClick={openCreateDialog}>
          <Plus className="mr-1.5 h-4 w-4" />
          Nova Sugestão
        </Button>
      </div>

      <Tabs value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}>
        <TabsList>
          <TabsTrigger value="all">Todas ({rounds.length})</TabsTrigger>
          <TabsTrigger value="open">
            Em aberto ({rounds.filter((r) => r.status === "open").length})
          </TabsTrigger>
          <TabsTrigger value="closed">
            Histórico / Encerradas ({rounds.filter((r) => r.status === "closed").length})
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {isLoading ? (
        <p className="py-8 text-sm text-muted-foreground">Carregando sugestões...</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-card p-10 text-center">
          <p className="text-sm text-muted-foreground">
            Nenhuma sugestão encontrada neste filtro.
          </p>
          {rounds.length === 0 && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link to="/filiais">1. Cadastrar Filiais</Link>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <Link to="/fornecedores">2. Cadastrar Fornecedores e Mix</Link>
              </Button>
              <Button size="sm" onClick={openCreateDialog}>
                3. Nova Sugestão
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-3">
          {filtered.map((round) => {
            const totalBranches = round.round_branch_links.length;
            const responded = round.round_branch_links.filter((l) => l.submitted_at).length;
            const totalBoxes = round.round_responses.reduce((sum, r) => sum + r.quantity, 0);
            const isOpen = round.status === "open";

            return (
              <div
                key={round.id}
                className="flex flex-col justify-between gap-4 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={isOpen ? "default" : "secondary"}>
                      {isOpen ? "Em aberto" : "Encerrada"}
                    </Badge>
                    <span className="text-xs font-medium text-muted-foreground">
                      {round.suppliers?.name ?? "Fornecedor"}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      · {new Date(round.created_at).toLocaleDateString("pt-BR")}
                    </span>
                  </div>
                  <Link
                    to="/sugestoes/$roundId"
                    params={{ roundId: round.id }}
                    className="block truncate text-base font-bold text-foreground hover:text-primary"
                  >
                    {round.title}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    <span className="font-mono font-medium text-foreground">
                      {responded}/{totalBranches}
                    </span>{" "}
                    filiais responderam ·{" "}
                    <span className="font-mono font-medium text-foreground">{totalBoxes}</span>{" "}
                    caixas no total
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button size="sm" asChild>
                    <Link to="/sugestoes/$roundId" params={{ roundId: round.id }}>
                      Abrir Grade
                    </Link>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleQuickExport(round, "pdf")}
                    title="Baixar respostas em PDF"
                  >
                    <FileDown className="mr-1 h-4 w-4" />
                    PDF
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleQuickExport(round, "excel")}
                    title="Baixar respostas em Excel"
                  >
                    <FileSpreadsheet className="mr-1 h-4 w-4" />
                    Excel
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => copyRoundMutation.mutate(round)}
                    title="Copiar sugestão"
                  >
                    <Copy className="mr-1 h-4 w-4" />
                    Copiar
                  </Button>
                  {isOpen && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => closeRoundMutation.mutate(round.id)}
                    >
                      <Lock className="mr-1 h-4 w-4" />
                      Encerrar
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-destructive hover:text-destructive"
                    aria-label={`Excluir ${round.title}`}
                    onClick={() => deleteRoundMutation.mutate(round.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Dialog Nova Sugestão */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Nova Sugestão de Pedido</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createRoundMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label>Fornecedor / Marca</Label>
              <Select
                value={supplierId}
                onValueChange={(val) => {
                  setSupplierId(val);
                  const sup = suppliers.find((s) => s.id === val);
                  if (sup) {
                    setTitle(`${sup.name} — ${new Date().toLocaleDateString("pt-BR")}`);
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o fornecedor" />
                </SelectTrigger>
                <SelectContent>
                  {suppliers.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="round-title">Identificação da Rodada</Label>
              <Input
                id="round-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Seara — Semana 48"
              />
            </div>

            <div className="space-y-2">
              <Label>Filiais participantes (gerar link para cada uma)</Label>
              <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border border-border p-3">
                {branches.map((branch) => {
                  const checked = selectedBranches.includes(branch.id);
                  return (
                    <label
                      key={branch.id}
                      className="flex cursor-pointer items-center gap-2 text-sm text-foreground"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(val) => {
                          setSelectedBranches((prev) =>
                            val ? [...prev, branch.id] : prev.filter((id) => id !== branch.id),
                          );
                        }}
                      />
                      <span className="font-mono text-xs text-muted-foreground">
                        {branch.code}
                      </span>
                      <span>{branch.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={createRoundMutation.isPending}>
                {createRoundMutation.isPending ? "Criando..." : "Criar e Gerar Links"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}