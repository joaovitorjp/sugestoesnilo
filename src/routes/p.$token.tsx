import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Lock, Minus, Package, Plus, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/BrandLogo";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BranchSignatureDialog, SignaturePreview } from "@/components/BranchSignature";
import type { BranchSignature } from "@/lib/branch-signature";
import {
  getBranchFormByToken,
  submitBranchFormByToken,
  type PublicBranchFormData,
} from "@/lib/branch-form.functions";
import { parseBoxQuantity } from "@/lib/round-math";
import { isBranchSuggestionClosed } from "@/lib/branch-closure";

export const Route = createFileRoute("/p/$token")({
  loader: async ({ params }) => {
    const form = await getBranchFormByToken({ data: { token: params.token } });
    return { form };
  },
  head: ({ loaderData }) => {
    const form = loaderData?.form;
    const title = form
      ? `${form.branchName} · ${form.supplierName} — Nilo Atacadista`
      : "Sugestão de Pedido — Nilo Atacadista";
    const description = form
      ? `Preenchimento de sugestão de pedido (${form.roundTitle}) para ${form.branchName}.`
      : "Formulário de sugestão de pedido por filial.";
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
  component: BranchFormPage,
});

function BranchFormPage() {
  const { token } = Route.useParams();
  const { form } = Route.useLoaderData();

  if (!form) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="max-w-md rounded-lg border border-border bg-card p-6 text-center">
          <h1 className="text-xl font-bold text-foreground">Link não encontrado</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Verifique com o comprador do Nilo Atacadista se o endereço está correto.
          </p>
        </div>
      </main>
    );
  }

  return <BranchFormBody token={token} initialForm={form} />;
}

function BranchFormBody({
  token,
  initialForm,
}: {
  token: string;
  initialForm: PublicBranchFormData;
}) {
  const submitFn = useServerFn(submitBranchFormByToken);
  const [respondentName, setRespondentName] = useState(initialForm.respondentName);
  const [submittedAt, setSubmittedAt] = useState<string | null>(initialForm.submittedAt);
  const [saving, setSaving] = useState(false);
  const [signatureOpen, setSignatureOpen] = useState(false);
  const [signature, setSignature] = useState(initialForm.signature);
  const [values, setValues] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const item of initialForm.items) {
      map[item.id] = !item.priceLocked && item.quantity > 0 ? String(item.quantity) : "";
    }
    return map;
  });

  const isClosed = isBranchSuggestionClosed(initialForm.roundStatus, initialForm.branchClosedAt);
  const lockedItemsCount = useMemo(
    () => initialForm.items.filter((item) => item.priceLocked).length,
    [initialForm.items],
  );

  const summary = useMemo(() => {
    let totalBoxes = 0;
    let filledItems = 0;
    for (const item of initialForm.items) {
      if (item.priceLocked) continue;
      const parsed = parseBoxQuantity(values[item.id] ?? "");
      if (parsed && parsed > 0) {
        totalBoxes += parsed;
        filledItems += 1;
      }
    }
    return { totalBoxes, filledItems };
  }, [initialForm.items, values]);

  function updateQty(itemId: string, raw: string) {
    if (raw === "" || /^\d{0,5}$/.test(raw)) {
      setValues((prev) => ({ ...prev, [itemId]: raw }));
    }
  }

  function stepQty(itemId: string, delta: number) {
    const current = parseBoxQuantity(values[itemId] ?? "") ?? 0;
    const next = Math.max(0, Math.min(99999, current + delta));
    setValues((prev) => ({ ...prev, [itemId]: next === 0 ? "" : String(next) }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (isClosed || saving) return;
    setSignatureOpen(true);
  }

  async function handleSignedSubmit(signed: BranchSignature) {
    if (isClosed || saving) return;

    const quantities: Array<{ roundItemId: string; quantity: number }> = [];
    for (const item of initialForm.items) {
      if (item.priceLocked) {
        quantities.push({ roundItemId: item.id, quantity: 0 });
        continue;
      }
      const parsed = parseBoxQuantity(values[item.id] ?? "");
      if (parsed === null) {
        toast.error(`Quantidade inválida para ${item.name}. Use números inteiros.`);
        return;
      }
      quantities.push({ roundItemId: item.id, quantity: parsed });
    }

    setSaving(true);
    try {
      const res = await submitFn({
        data: {
          token,
          respondentName: respondentName.trim(),
          signature: signed,
          quantities,
        },
      });
      setSubmittedAt(res.submittedAt);
      setSignature(signed);
      setSignatureOpen(false);
      toast.success("Sugestão enviada para o comprador!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao enviar sugestão.");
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
              Sugestão de Pedido
            </p>
            <h1 className="mt-0.5 text-xl font-bold text-foreground">
              {initialForm.supplierName} — {initialForm.roundTitle}
            </h1>
          </div>
          <div className="rounded-md border border-border bg-surface-subtle px-3 py-1.5 text-right">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">Filial</p>
            <p className="text-sm font-semibold text-foreground">{initialForm.branchName}</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-5">
        {isClosed && (
          <div className="mb-4 flex items-center gap-2.5 rounded-lg border border-border bg-muted px-4 py-3 text-sm text-foreground">
            <Lock className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span>{initialForm.roundStatus === "closed"
              ? "Esta sugestão foi encerrada pelo comprador e não aceita mais alterações."
              : "Esta sugestão foi encerrada pelo comprador para esta loja e não aceita mais alterações."}</span>
          </div>
        )}

        {submittedAt && !isClosed && (
          <div className="mb-4 flex items-center gap-2.5 rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-sm text-foreground">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
            <span>
              Sugestão enviada em {new Date(submittedAt).toLocaleString("pt-BR")}. Você ainda pode
              ajustar e reenviar enquanto estiver em aberto.
            </span>
          </div>
        )}

        {lockedItemsCount > 0 && (
          <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-foreground">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <span>
              {lockedItemsCount}{" "}
              {lockedItemsCount === 1
                ? "item está travado pelo comprador."
                : "itens estão travados pelo comprador."}{" "}
              Apenas o comprador do painel pode destravar.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} id="branch-suggestion-form" className="space-y-4">
          <div className="rounded-lg border border-border bg-card p-4">
            <Label htmlFor="respondent-name" className="text-xs text-muted-foreground">
              Nome do encarregado / responsável (opcional)
            </Label>
            <Input
              id="respondent-name"
              className="mt-1.5 max-w-sm"
              disabled={isClosed}
              value={respondentName}
              onChange={(e) => setRespondentName(e.target.value)}
              placeholder="Ex.: Carlos (Perecíveis)"
            />
          </div>

          <div className="space-y-2.5">
            {initialForm.items.map((item) => {
              const isItemLocked = item.priceLocked;
              const raw = values[item.id] ?? "";
              const hasQty = !isItemLocked && (parseBoxQuantity(raw) ?? 0) > 0;
              const inputDisabled = isClosed || isItemLocked;
              return (
                <div
                  key={item.id}
                  className={`flex flex-col gap-3 rounded-lg border bg-card p-3.5 sm:flex-row sm:items-center sm:justify-between ${
                    isItemLocked
                      ? "border-warning/40 bg-muted/40"
                      : hasQty
                        ? "border-primary/40"
                        : "border-border"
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
                      {isItemLocked && (
                        <div className="mt-2 inline-flex items-start gap-1.5 rounded-md border border-warning/40 bg-warning/10 px-2.5 py-1 text-xs font-medium text-foreground">
                          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                          <span>
                            Travado:{" "}
                            {item.priceLockMessage || "Item travado pelo comprador."}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 sm:shrink-0">
                    <span className="mr-1 text-xs text-muted-foreground">Caixas</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-9 w-9"
                      disabled={inputDisabled}
                      aria-label={`Diminuir caixas de ${item.name}`}
                      onClick={() => stepQty(item.id, -1)}
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </Button>
                    <Input
                      type="text"
                      inputMode="numeric"
                      disabled={inputDisabled}
                      aria-label={`Quantidade em caixas de ${item.name}`}
                      value={isItemLocked ? "0" : raw}
                      onChange={(e) => updateQty(item.id, e.target.value)}
                      placeholder="0"
                      className="h-9 w-20 text-center font-mono text-base font-semibold tabular-nums"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-9 w-9"
                      disabled={inputDisabled}
                      aria-label={`Aumentar caixas de ${item.name}`}
                      onClick={() => stepQty(item.id, 1)}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </form>
        {signature && submittedAt && (
          <section className="mt-5 border-t border-border pt-4">
            <h2 className="mb-2 text-sm font-semibold text-foreground">Assinatura registrada</h2>
            <div className="max-w-sm border border-border"><SignaturePreview signature={signature} /></div>
            <p className="mt-2 text-xs text-muted-foreground">{new Date(submittedAt).toLocaleString("pt-BR")}</p>
          </section>
        )}
      </main>

      <BranchSignatureDialog open={signatureOpen} onOpenChange={setSignatureOpen} saving={saving} branchName={initialForm.branchName} onConfirm={handleSignedSubmit} />

      {!isClosed && (
        <div className="fixed inset-x-0 bottom-0 border-t border-border bg-card/95 backdrop-blur">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
            <div className="text-sm">
              <span className="font-mono font-semibold tabular-nums text-foreground">
                {summary.totalBoxes} cx
              </span>
              <span className="ml-2 text-xs text-muted-foreground">
                ({summary.filledItems} {summary.filledItems === 1 ? "item" : "itens"})
              </span>
            </div>
            <Button type="submit" form="branch-suggestion-form" disabled={saving}>
              <Send className="mr-2 h-4 w-4" />
              {saving
                ? "Enviando..."
                : submittedAt
                  ? "Atualizar Sugestão"
                  : "Enviar Sugestão"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}