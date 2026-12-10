import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/filiais")({
  head: () => ({
    meta: [
      { title: "Filiais — Nilo Atacadista" },
      { name: "description", content: "Cadastro e ordenação das filiais do Nilo Atacadista." },
      { property: "og:title", content: "Filiais — Nilo Atacadista" },
      { property: "og:description", content: "Cadastro e ordenação das filiais do Nilo Atacadista." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BranchesPage,
});

interface BranchRow {
  id: string;
  name: string;
  code: string;
  sort_order: number;
}

function BranchesPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<BranchRow | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");

  const { data: branches = [], isLoading } = useQuery({
    queryKey: ["branches"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("branches")
        .select("id, name, code, sort_order")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as BranchRow[];
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const cleanName = name.trim();
      const cleanCode = code.trim();
      if (!cleanName) throw new Error("Informe o nome da filial.");
      if (editing) {
        const { error } = await supabase
          .from("branches")
          .update({ name: cleanName, code: cleanCode })
          .eq("id", editing.id);
        if (error) throw error;
      } else {
        const nextOrder = branches.length > 0 ? Math.max(...branches.map((b) => b.sort_order)) + 1 : 0;
        const { error } = await supabase.from("branches").insert({
          user_id: user.id,
          name: cleanName,
          code: cleanCode,
          sort_order: nextOrder,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["branches"] });
      toast.success(editing ? "Filial atualizada." : "Filial cadastrada.");
      setOpen(false);
      setEditing(null);
      setCode("");
      setName("");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao salvar filial."),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("branches").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["branches"] });
      toast.success("Filial removida.");
    },
    onError: () => toast.error("Não foi possível excluir a filial."),
  });

  async function moveBranch(index: number, dir: -1 | 1) {
    const target = index + dir;
    const a = branches[index];
    const b = branches[target];
    if (!a || !b) return;
    await Promise.all([
      supabase.from("branches").update({ sort_order: target }).eq("id", a.id),
      supabase.from("branches").update({ sort_order: index }).eq("id", b.id),
    ]);
    queryClient.invalidateQueries({ queryKey: ["branches"] });
  }

  function openCreate() {
    setEditing(null);
    setCode("");
    setName("");
    setOpen(true);
  }

  function openEdit(branch: BranchRow) {
    setEditing(branch);
    setCode(branch.code);
    setName(branch.name);
    setOpen(true);
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-foreground sm:text-2xl">Filiais</h1>
          <p className="text-sm text-muted-foreground">
            A ordem abaixo define como as colunas das lojas aparecem lado a lado na grade e no PDF.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-1.5 h-4 w-4" />
          Nova Filial
        </Button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-24">Ordem</TableHead>
              <TableHead className="w-28">Sigla / Cód.</TableHead>
              <TableHead>Nome da Filial</TableHead>
              <TableHead className="w-32 text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={4} className="py-8 text-center text-sm text-muted-foreground">
                  Carregando filiais...
                </TableCell>
              </TableRow>
            ) : branches.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="py-10 text-center text-sm text-muted-foreground">
                  Nenhuma filial cadastrada ainda. Clique em &ldquo;Nova Filial&rdquo; para começar.
                </TableCell>
              </TableRow>
            ) : (
              branches.map((branch, idx) => (
                <TableRow key={branch.id}>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        disabled={idx === 0}
                        aria-label={`Mover ${branch.name} para cima`}
                        onClick={() => moveBranch(idx, -1)}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        disabled={idx === branches.length - 1}
                        aria-label={`Mover ${branch.name} para baixo`}
                        onClick={() => moveBranch(idx, 1)}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell className="font-mono font-medium">{branch.code || "-"}</TableCell>
                  <TableCell className="font-medium text-foreground">{branch.name}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label={`Editar ${branch.name}`}
                        onClick={() => openEdit(branch)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        aria-label={`Excluir ${branch.name}`}
                        onClick={() => deleteMutation.mutate(branch.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar Filial" : "Nova Filial"}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="branch-code">Sigla / Código curto (para cabeçalho da grade)</Label>
              <Input
                id="branch-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Ex.: LJ01"
                maxLength={16}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="branch-name">Nome da Filial</Label>
              <Input
                id="branch-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Loja 01 - Centro"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saveMutation.isPending}>
                {saveMutation.isPending ? "Salvando..." : "Salvar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}