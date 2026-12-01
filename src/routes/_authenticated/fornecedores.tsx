import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Copy, DollarSign, Download, FileSpreadsheet, Pencil, Plus, Trash2 } from "lucide-react";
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
import { ProductThumb } from "@/components/ProductThumb";
import { ProductImageField } from "@/components/ProductImageField";
import { SupplierPriceLinkDialog } from "@/components/SupplierPriceLinkDialog";
import { supabase } from "@/integrations/supabase/client";
import { downloadExcelTemplate, parseExcelFile } from "@/lib/excel-import";
import {
  formatBrazilianCurrency,
  formatCurrencyInput,
  parseBrazilianCurrency,
} from "@/lib/price-format";
import {
  formatBrazilianPhone,
  normalizeBrazilianWhatsApp,
  validateOptionalWhatsApp,
} from "@/lib/whatsapp-share";

export const Route = createFileRoute("/_authenticated/fornecedores")({
  head: () => ({
    meta: [
      { title: "Fornecedores e Mix — Nilo Atacadista" },
      {
        name: "description",
        content: "Cadastro de fornecedores, mix de produtos, gramaturas e importação via Excel.",
      },
      { property: "og:title", content: "Fornecedores e Mix — Nilo Atacadista" },
      {
        property: "og:description",
        content: "Cadastro de fornecedores, mix de produtos, gramaturas e importação via Excel.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SuppliersPage,
});

interface SupplierRow {
  id: string;
  name: string;
  rep_name: string;
  whatsapp: string;
}

interface ProductRow {
  id: string;
  supplier_id: string;
  nilo_code: string;
  supplier_code: string;
  name: string;
  weight: string;
  image_url: string;
  sort_order: number;
  cost: number | null;
  cost_updated_at: string | null;
}

function SuppliersPage() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const excelInputRef = useRef<HTMLInputElement>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Supplier dialog state
  const [supDialogOpen, setSupDialogOpen] = useState(false);
  const [editingSup, setEditingSup] = useState<SupplierRow | null>(null);
  const [supName, setSupName] = useState("");
  const [supRep, setSupRep] = useState("");
  const [supWhatsapp, setSupWhatsapp] = useState("");

  // Product dialog state
  const [prodDialogOpen, setProdDialogOpen] = useState(false);
  const [editingProd, setEditingProd] = useState<ProductRow | null>(null);
  const [prodNiloCode, setProdNiloCode] = useState("");
  const [prodCode, setProdCode] = useState("");
  const [prodName, setProdName] = useState("");
  const [prodWeight, setProdWeight] = useState("");
  const [prodCost, setProdCost] = useState("");
  const [prodImageUrl, setProdImageUrl] = useState("");
  const [importingExcel, setImportingExcel] = useState(false);
  const [priceLinkDialogOpen, setPriceLinkDialogOpen] = useState(false);

  const { data: suppliers = [], isLoading: loadingSuppliers } = useQuery({
    queryKey: ["suppliers"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("suppliers")
        .select("id, name, rep_name, whatsapp")
        .order("name", { ascending: true });
      if (error) throw error;
      return data as SupplierRow[];
    },
  });

  const activeSupplier =
    suppliers.find((s) => s.id === selectedId) ?? suppliers[0] ?? null;

  const { data: products = [], isLoading: loadingProducts } = useQuery({
    queryKey: ["supplier-products", activeSupplier?.id],
    enabled: Boolean(activeSupplier?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("supplier_products")
        .select(
          "id, supplier_id, nilo_code, supplier_code, name, weight, image_url, sort_order, cost, cost_updated_at",
        )
        .eq("supplier_id", activeSupplier!.id)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as ProductRow[];
    },
  });

  const saveSupplierMutation = useMutation({
    mutationFn: async () => {
      const cleanName = supName.trim();
      if (!cleanName) throw new Error("Informe o nome do fornecedor/marca.");
      const whatsappError = validateOptionalWhatsApp(supWhatsapp);
      if (whatsappError) throw new Error(whatsappError);
      const normalizedWhatsapp = normalizeBrazilianWhatsApp(supWhatsapp);
      if (editingSup) {
        const { error } = await supabase
          .from("suppliers")
          .update({ name: cleanName, rep_name: supRep.trim(), whatsapp: normalizedWhatsapp })
          .eq("id", editingSup.id);
        if (error) throw error;
        return editingSup.id;
      } else {
        const { data, error } = await supabase
          .from("suppliers")
          .insert({
            user_id: user.id,
            name: cleanName,
            rep_name: supRep.trim(),
            whatsapp: normalizedWhatsapp,
          })
          .select("id")
          .single();
        if (error) throw error;
        return data.id as string;
      }
    },
    onSuccess: (id) => {
      queryClient.invalidateQueries({ queryKey: ["suppliers"] });
      setSelectedId(id);
      setSupDialogOpen(false);
      toast.success(editingSup ? "Fornecedor atualizado." : "Fornecedor cadastrado.");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao salvar."),
  });

  const deleteSupplierMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("suppliers").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["suppliers"] });
      setSelectedId(null);
      toast.success("Fornecedor excluído.");
    },
    onError: () => toast.error("Não foi possível excluir o fornecedor."),
  });

  const saveProductMutation = useMutation({
    mutationFn: async () => {
      if (!activeSupplier) throw new Error("Selecione um fornecedor.");
      const cleanNiloCode = prodNiloCode.trim();
      const cleanCode = prodCode.trim();
      const cleanName = prodName.trim();
      if (!cleanCode || !cleanName) {
        throw new Error("Informe o código do fornecedor e o nome do produto.");
      }
      const parsedCost = parseBrazilianCurrency(prodCost);
      if (parsedCost === "invalid") {
        throw new Error("Informe um custo válido (ex.: 18,90).");
      }

      if (editingProd) {
        const costChanged = editingProd.cost !== parsedCost;
        const { error } = await supabase
          .from("supplier_products")
          .update({
            code: cleanCode,
            nilo_code: cleanNiloCode,
            supplier_code: cleanCode,
            name: cleanName,
            weight: prodWeight.trim(),
            image_url: prodImageUrl.trim(),
            cost: parsedCost,
            ...(costChanged ? { cost_updated_at: new Date().toISOString() } : {}),
          })
          .eq("id", editingProd.id);
        if (error) throw error;
      } else {
        const nextOrder =
          products.length > 0 ? Math.max(...products.map((p) => p.sort_order)) + 1 : 0;
        const { error } = await supabase.from("supplier_products").insert({
          user_id: user.id,
          supplier_id: activeSupplier.id,
          code: cleanCode,
          nilo_code: cleanNiloCode,
          supplier_code: cleanCode,
          name: cleanName,
          weight: prodWeight.trim(),
          image_url: prodImageUrl.trim(),
          cost: parsedCost,
          cost_updated_at: parsedCost !== null ? new Date().toISOString() : null,
          sort_order: nextOrder,
        });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["supplier-products", activeSupplier?.id] });
      setProdDialogOpen(false);
      toast.success(editingProd ? "Produto atualizado." : "Produto incluído no mix.");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Erro ao salvar produto."),
  });

  const duplicateProductMutation = useMutation({
    mutationFn: async (prod: ProductRow) => {
      const nextOrder =
        products.length > 0 ? Math.max(...products.map((p) => p.sort_order)) + 1 : 0;
      const { error } = await supabase.from("supplier_products").insert({
        user_id: user.id,
        supplier_id: prod.supplier_id,
        code: `${prod.supplier_code}-COPIA`,
        nilo_code: prod.nilo_code,
        supplier_code: `${prod.supplier_code}-COPIA`,
        name: `${prod.name} (cópia)`,
        weight: prod.weight,
        image_url: prod.image_url,
        sort_order: nextOrder,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["supplier-products", activeSupplier?.id] });
      toast.success("Item copiado no mix.");
    },
    onError: () => toast.error("Não foi possível copiar o item."),
  });

  const deleteProductMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("supplier_products").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["supplier-products", activeSupplier?.id] });
      toast.success("Item excluído.");
    },
    onError: () => toast.error("Não foi possível excluir o item."),
  });

  async function handleExcelUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !activeSupplier) return;
    setImportingExcel(true);
    try {
      const rows = await parseExcelFile(file);
      if (rows.length === 0) {
        toast.error("Nenhum produto encontrado na planilha.");
        return;
      }
      const baseOrder =
        products.length > 0 ? Math.max(...products.map((p) => p.sort_order)) + 1 : 0;
      const payload = rows.map((row, idx) => ({
        user_id: user.id,
        supplier_id: activeSupplier.id,
        code: row.supplier_code,
        nilo_code: row.nilo_code,
        supplier_code: row.supplier_code,
        name: row.name,
        weight: row.weight,
        image_url: row.image_url,
        sort_order: baseOrder + idx,
      }));
      const { error } = await supabase.from("supplier_products").insert(payload);
      if (error) throw error;
      queryClient.invalidateQueries({ queryKey: ["supplier-products", activeSupplier.id] });
      toast.success(`${rows.length} produtos importados da planilha!`);
    } catch {
      toast.error("Erro ao importar planilha. Verifique o formato (.xlsx, .xls ou .csv).");
    } finally {
      setImportingExcel(false);
      e.target.value = "";
    }
  }

  function openNewSupplier() {
    setEditingSup(null);
    setSupName("");
    setSupRep("");
    setSupWhatsapp("");
    setSupDialogOpen(true);
  }

  function openEditSupplier(sup: SupplierRow) {
    setEditingSup(sup);
    setSupName(sup.name);
    setSupRep(sup.rep_name);
    setSupWhatsapp(formatBrazilianPhone(sup.whatsapp));
    setSupDialogOpen(true);
  }

  function openNewProduct() {
    setEditingProd(null);
    setProdNiloCode("");
    setProdCode("");
    setProdName("");
    setProdWeight("");
    setProdCost("");
    setProdImageUrl("");
    setProdDialogOpen(true);
  }

  function openEditProduct(prod: ProductRow) {
    setEditingProd(prod);
    setProdNiloCode(prod.nilo_code);
    setProdCode(prod.supplier_code);
    setProdName(prod.name);
    setProdWeight(prod.weight);
    setProdCost(formatCurrencyInput(prod.cost));
    setProdImageUrl(prod.image_url);
    setProdDialogOpen(true);
  }

  return (
    <section className="grid gap-6 lg:grid-cols-[280px_1fr]">
      {/* Lista de Fornecedores */}
      <aside className="space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-foreground">Fornecedores</h1>
          <Button size="sm" onClick={openNewSupplier}>
            <Plus className="mr-1 h-4 w-4" />
            Novo
          </Button>
        </div>

        <div className="rounded-lg border border-border bg-card">
          {loadingSuppliers ? (
            <p className="p-4 text-sm text-muted-foreground">Carregando...</p>
          ) : suppliers.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">
              Cadastre fornecedores como Seara, Sadia ou Aurora para montar o mix de produtos.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {suppliers.map((sup) => {
                const selected = activeSupplier?.id === sup.id;
                return (
                  <li
                    key={sup.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 transition-colors ${
                      selected ? "bg-accent" : "hover:bg-muted/60"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(sup.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-sm font-semibold text-foreground">{sup.name}</p>
                      {sup.rep_name && (
                        <p className="truncate text-xs text-muted-foreground">
                          Rep.: {sup.rep_name}
                        </p>
                      )}
                      {sup.whatsapp && (
                        <p className="truncate text-xs text-muted-foreground">
                          WhatsApp: {formatBrazilianPhone(sup.whatsapp)}
                        </p>
                      )}
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        aria-label={`Editar ${sup.name}`}
                        onClick={() => openEditSupplier(sup)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive hover:text-destructive"
                        aria-label={`Excluir ${sup.name}`}
                        onClick={() => deleteSupplierMutation.mutate(sup.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>

      {/* Mix de Produtos do Fornecedor Selecionado */}
      <div className="min-w-0 space-y-4">
        {!activeSupplier ? (
          <div className="rounded-lg border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
            Cadastre ou selecione um fornecedor ao lado para gerenciar o mix de produtos.
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-foreground">
                  Mix de Produtos · {activeSupplier.name}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {products.length} {products.length === 1 ? "item cadastrado" : "itens cadastrados"}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={excelInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleExcelUpload}
                  className="hidden"
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPriceLinkDialogOpen(true)}
                >
                  <DollarSign className="mr-1.5 h-4 w-4" />
                  Tabela de Preços
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => downloadExcelTemplate(activeSupplier.name)}
                >
                  <Download className="mr-1.5 h-4 w-4" />
                  Modelo Excel
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={importingExcel}
                  onClick={() => excelInputRef.current?.click()}
                >
                  <FileSpreadsheet className="mr-1.5 h-4 w-4" />
                  {importingExcel ? "Importando..." : "Importar Excel"}
                </Button>
                <Button size="sm" onClick={openNewProduct}>
                  <Plus className="mr-1.5 h-4 w-4" />
                  Incluir Produto
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-14">Foto</TableHead>
                    <TableHead className="w-28">Código Nilo</TableHead>
                    <TableHead className="w-32">Cód. fornecedor</TableHead>
                    <TableHead>Produto</TableHead>
                    <TableHead className="w-28">Gramatura</TableHead>
                    <TableHead className="w-32 text-right">Custo</TableHead>
                    <TableHead className="w-32 text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingProducts ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">
                        Carregando produtos...
                      </TableCell>
                    </TableRow>
                  ) : products.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground">
                        Nenhum produto no mix de {activeSupplier.name}. Inclua manualmente ou importe
                        uma planilha Excel.
                      </TableCell>
                    </TableRow>
                  ) : (
                    products.map((prod) => (
                      <TableRow key={prod.id}>
                        <TableCell>
                          <ProductThumb src={prod.image_url} alt={prod.name} size="sm" />
                        </TableCell>
                        <TableCell className="font-mono text-xs font-semibold">
                          {prod.nilo_code || "-"}
                        </TableCell>
                        <TableCell className="font-mono text-xs font-semibold">
                          {prod.supplier_code}
                        </TableCell>
                        <TableCell className="font-medium text-foreground">{prod.name}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {prod.weight || "-"}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="font-mono text-sm font-semibold tabular-nums text-foreground">
                            {formatBrazilianCurrency(prod.cost)}
                          </div>
                          {prod.cost_updated_at && prod.cost !== null && (
                            <div className="text-[11px] text-muted-foreground">
                              {new Date(prod.cost_updated_at).toLocaleDateString("pt-BR")}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-0.5">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              title="Editar"
                              aria-label={`Editar ${prod.name}`}
                              onClick={() => openEditProduct(prod)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              title="Copiar item"
                              aria-label={`Copiar ${prod.name}`}
                              onClick={() => duplicateProductMutation.mutate(prod)}
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              title="Excluir item"
                              aria-label={`Excluir ${prod.name}`}
                              onClick={() => deleteProductMutation.mutate(prod.id)}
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
          </>
        )}
      </div>

      {/* Dialog Fornecedor */}
      <Dialog open={supDialogOpen} onOpenChange={setSupDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingSup ? "Editar Fornecedor" : "Novo Fornecedor"}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveSupplierMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="sup-name">Marca / Fornecedor</Label>
              <Input
                id="sup-name"
                required
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                placeholder="Ex.: Seara"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sup-rep">Representante (opcional)</Label>
              <Input
                id="sup-rep"
                value={supRep}
                onChange={(e) => setSupRep(e.target.value)}
                placeholder="Ex.: Marcos Silva"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sup-whatsapp">WhatsApp (opcional)</Label>
              <Input
                id="sup-whatsapp"
                type="tel"
                inputMode="tel"
                value={supWhatsapp}
                onChange={(e) => setSupWhatsapp(e.target.value)}
                placeholder="Ex.: (11) 99999-9999"
              />
              <p className="text-xs text-muted-foreground">
                Informe com DDD para enviar os links das sugestões diretamente pelo WhatsApp.
              </p>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSupDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saveSupplierMutation.isPending}>
                Salvar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog Produto */}
      <Dialog open={prodDialogOpen} onOpenChange={setProdDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingProd ? "Editar Produto" : "Incluir Produto"}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveProductMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="prod-nilo-code">Código Nilo (opcional)</Label>
                <Input
                  id="prod-nilo-code"
                  value={prodNiloCode}
                  onChange={(e) => setProdNiloCode(e.target.value)}
                  placeholder="10421"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prod-code">Código do fornecedor</Label>
                <Input
                  id="prod-code"
                  required
                  value={prodCode}
                  onChange={(e) => setProdCode(e.target.value)}
                  placeholder="SEA-900"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="prod-weight">Gramatura</Label>
                <Input
                  id="prod-weight"
                  value={prodWeight}
                  onChange={(e) => setProdWeight(e.target.value)}
                  placeholder="Ex.: 5kg, 400g"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prod-cost">Custo (R$, opcional)</Label>
                <Input
                  id="prod-cost"
                  inputMode="decimal"
                  value={prodCost}
                  onChange={(e) => setProdCost(e.target.value)}
                  placeholder="Ex.: 18,90"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prod-name">Nome do Produto</Label>
              <Input
                id="prod-name"
                required
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder="Ex.: Linguiça Toscana Frescal"
              />
            </div>
            <ProductImageField
              value={prodImageUrl}
              alt={prodName || "Produto"}
              onChange={setProdImageUrl}
              disabled={saveProductMutation.isPending}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setProdDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saveProductMutation.isPending}>
                Salvar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <SupplierPriceLinkDialog
        open={priceLinkDialogOpen}
        onOpenChange={setPriceLinkDialogOpen}
        supplier={activeSupplier}
        userId={user.id}
      />
    </section>
  );
}