import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { CheckCircle2, Lock, Package, Save } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  formatBrazilianCurrency,
  formatCurrencyInput,
  parseBrazilianCurrency,
} from "@/lib/price-format";
import {
  getSupplierPriceFormByToken,
  submitSupplierPriceFormByToken,
  type PublicSupplierPriceFormData,
} from "@/lib/price-table.functions";

export const Route = createFileRoute("/precos/$token")({
  loader: async ({ params }) => {
    const form = await getSupplierPriceFormByToken({ data: { token: params.token } });
    return { form };
  },
  head: ({ loaderData }) => {
    const form = loaderData?.form;
    const title = form
      ? `Tabela de Preços · ${form.supplierName} — Nilo Atacadista`
      : "Atualização de Tabela de Preços — Nilo Atacadista";
    const description = form
      ? `Atualização de custos dos produtos do fornecedor ${form.supplierName} para o Nilo Atacadista.`
      : "Formulário de atualização de tabela de preços de fornecedores.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  component: SupplierPriceFormPage,
});

function SupplierPriceFormPage() {
  const { token } = Route.useParams();
  const { form } = Route.useLoaderData();

  if (!form) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="max-w-md rounded-lg border border-border bg-card p-6 text-center">
          <h1 className="text-xl font-bold text-foreground">Link não encontrado</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Verifique com o comprador do Nilo Atacadista se o link da tabela de preços está correto.
          </p>
        </div>
      </main>
    );
  }

  return <SupplierPriceFormBody token={token} initialForm={form} />;
}

function SupplierPriceFormBody({
  token,
  initialForm,
}: {
  token: string;
  initialForm: PublicSupplierPriceFormData;
}) {
  const submitFn = useServerFn(submitSupplierPriceFormByToken);
  const [respondentName, setRespondentName] = useState(
    initialForm.respondentName || initialForm.repName,
  );
  const [lastSubmittedAt, setLastSubmittedAt] = useState<string | null>(
    initialForm.lastSubmittedAt,
  );
  const [saving, setSaving] = useState(false);
  const [savedCosts, setSavedCosts] = useState<Record<string, number | null>>(() => {
    const map: Record<string, number | null> = {};
    for (const item of initialForm.items) map[item.id] = item.cost;
    return map;
  });
  const [values, setValues] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const item of initialForm.items) map[item.id] = formatCurrencyInput(item.cost);
    return map;
  });

  const isPaused = !initialForm.isActive;

  const summary = useMemo(() => {
    let filled = 0;
    let changed = 0;
    for (const item of initialForm.items) {
      const parsed = parseBrazilianCurrency(values[item.id] ?? "");
      if (typeof parsed === "number") filled += 1;
      if (parsed !== "invalid" && parsed !== (savedCosts[item.id] ?? null)) {
        changed += 1;
      }
    }
    return { filled, changed };
  }, [initialForm.items, savedCosts, values]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isPaused || saving) return;

    const prices: Array<{ productId: string; cost: number | null }> = [];
    for (const item of initialForm.items) {
      const parsed = parseBrazilianCurrency(values[item.id] ?? "");
      if (parsed === "invalid") {
        toast.error(`Custo inválido para ${item.name}. Use um valor como 18,90.`);
        return;
      }
      prices.push({ productId: item.id, cost: parsed });
    }

    setSaving(true);
    try {
      const res = await submitFn({
        data: {
          token,
          respondentName: respondentName.trim(),
          prices,
        },
      });
      const nextSaved: Record<string, number | null> = {};
      const nextValues: Record<string, string> = {};
      for (const entry of prices) {
        nextSaved[entry.productId] = entry.cost;
        nextValues[entry.productId] = formatCurrencyInput(entry.cost);
      }
      setSavedCosts(nextSaved);
      setValues(nextValues);
      setLastSubmittedAt(res.submittedAt);
      toast.success(
        res.updatedCount > 0
          ? `Tabela atualizada (${res.updatedCount} ${res.updatedCount === 1 ? "item alterado" : "itens alterados"})!`
          : "Tabela de preços confirmada com sucesso!",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao salvar tabela de preços.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-background pb-28">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div>
            <BrandLogo className="mb-2 max-h-9 max-w-48" />
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Atualização de Tabela de Preços
            </p>
            <h1 className="mt-0.5 text-xl font-bold text-foreground">{initialForm.supplierName}</h1>
          </div>
          <div className="rounded-md border border-border bg-surface-subtle px-3 py-1.5 text-right">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Mix</p>
            <p className="text-sm font-semibold text-foreground">
              {initialForm.items.length} {initialForm.items.length === 1 ? "produto" : "produtos"}
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-5">
        {isPaused && (
          <div className="mb-4 flex items-center gap-2.5 rounded-lg border border-border bg-muted px-4 py-3 text-sm text-foreground">
            <Lock className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span>Este link foi pausado pelo comprador e não aceita alterações no momento.</span>
          </div>
        )}

        {lastSubmittedAt && !isPaused && (
          <div className="mb-4 flex items-center gap-2.5 rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-sm text-foreground">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
            <span>
              Última atualização enviada em {new Date(lastSubmittedAt).toLocaleString("pt-BR")}.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} id="supplier-price-form" className="space-y-4">
          <div className="rounded-lg border border-border bg-card p-4">
            <Label htmlFor="price-respondent-name" className="text-xs text-muted-foreground">
              Nome do representante / responsável (opcional)
            </Label>
            <Input
              id="price-respondent-name"
              className="mt-1.5 max-w-sm"
              disabled={isPaused}
              value={respondentName}
              onChange={(e) => setRespondentName(e.target.value)}
              placeholder="Ex.: Marcos Silva"
            />
          </div>

          {initialForm.items.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
              Nenhum produto cadastrado para este fornecedor ainda.
            </div>
          ) : (
            <div className="space-y-2.5">
              {initialForm.items.map((item) => {
                const raw = values[item.id] ?? "";
                const parsed = parseBrazilianCurrency(raw);
                const currentSaved = savedCosts[item.id] ?? null;
                const isChanged = parsed !== "invalid" && parsed !== currentSaved;
                return (
                  <div
                    key={item.id}
                    className={`flex flex-col gap-3 rounded-lg border bg-card p-3.5 sm:flex-row sm:items-center sm:justify-between ${
                      isChanged ? "border-primary/50" : "border-border"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="h-14 w-14 shrink-0 rounded-md border border-border object-cover"
                        />
                      ) : (
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md border border-border bg-muted text-muted-foreground">
                          <Package className="h-5 w-5" aria-hidden="true" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-medium leading-snug text-foreground">{item.name}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          {item.niloCode && (
                            <span className="font-mono font-medium text-foreground">
                              Nilo: {item.niloCode}
                            </span>
                          )}
                          <span className="font-mono font-medium text-foreground">
                            Fornecedor: {item.supplierCode}
                          </span>
                          {item.weight && <span>· {item.weight}</span>}
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Custo atual:{" "}
                          <span className="font-mono font-medium text-foreground">
                            {formatBrazilianCurrency(currentSaved)}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 sm:shrink-0">
                      <Label
                        htmlFor={`cost-${item.id}`}
                        className="text-xs font-medium text-muted-foreground"
                      >
                        R$
                      </Label>
                      <Input
                        id={`cost-${item.id}`}
                        type="text"
                        inputMode="decimal"
                        disabled={isPaused}
                        aria-label={`Novo custo de ${item.name}`}
                        value={raw}
                        onChange={(e) =>
                          setValues((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="0,00"
                        className={`h-9 w-28 text-right font-mono text-sm font-semibold tabular-nums ${
                          parsed === "invalid" ? "border-destructive focus-visible:ring-destructive" : ""
                        }`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </form>
      </main>

      {!isPaused && initialForm.items.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 border-t border-border bg-card/95 backdrop-blur">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
            <div className="text-sm">
              <span className="font-mono font-semibold tabular-nums text-foreground">
                {summary.filled}/{initialForm.items.length}
              </span>
              <span className="ml-1.5 text-xs text-muted-foreground">
                com custo{summary.changed > 0 ? ` · ${summary.changed} alterado(s)` : ""}
              </span>
            </div>
            <Button type="submit" form="supplier-price-form" disabled={saving}>
              <Save className="mr-2 h-4 w-4" />
              {saving ? "Salvando..." : "Salvar Tabela de Preços"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}