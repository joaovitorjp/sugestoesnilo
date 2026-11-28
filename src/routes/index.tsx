import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, ClipboardList, FileSpreadsheet, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/BrandLogo";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Nilo Atacadista — Sugestões de Pedido de Perecíveis" },
      {
        name: "description",
        content: "Coleta semanal de sugestões de pedidos por filial e consolidação lado a lado para compras no Nilo Atacadista.",
      },
      { property: "og:title", content: "Nilo Atacadista — Sugestões de Pedido de Perecíveis" },
      {
        property: "og:description",
        content: "Coleta semanal de sugestões de pedidos por filial e consolidação lado a lado para compras no Nilo Atacadista.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        navigate({ to: "/painel", replace: true });
      } else {
        setChecking(false);
      }
    });
  }, [navigate]);

  return (
    <main className="flex min-h-screen flex-col justify-between bg-background px-6 py-10">
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between">
        <div>
          <BrandLogo className="max-h-11 max-w-48 sm:max-w-56" />
          <p className="mt-1 text-xs text-muted-foreground">Central de Compras · Perecíveis</p>
        </div>
        <Button asChild size="sm" disabled={checking}>
          <Link to="/auth">Entrar no painel</Link>
        </Button>
      </header>

      <section className="mx-auto my-auto w-full max-w-4xl py-14">
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">
          Gestão semanal de pedidos
        </p>
        <h1 className="mt-3 max-w-2xl text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          Sugestões de pedido de todas as filiais, lado a lado em tempo real.
        </h1>
        <p className="mt-4 max-w-xl text-base text-muted-foreground">
          Cadastre fornecedores e o mix de produtos via Excel, gere o link exclusivo de cada loja e
          acompanhe as quantidades em caixas conforme os encarregados respondem.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link to="/auth">
              Acessar painel do comprador
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </div>

        <div className="mt-14 grid gap-6 border-t border-border pt-8 sm:grid-cols-3">
          <div className="space-y-1.5">
            <FileSpreadsheet className="h-5 w-5 text-primary" />
            <h2 className="text-base font-semibold text-foreground">Mix via Excel</h2>
            <p className="text-sm text-muted-foreground">
              Importe código Nilo, código do fornecedor, nome, gramatura e foto em segundos.
            </p>
          </div>
          <div className="space-y-1.5">
            <Link2 className="h-5 w-5 text-primary" />
            <h2 className="text-base font-semibold text-foreground">Link por filial</h2>
            <p className="text-sm text-muted-foreground">
              O encarregado abre direto no celular, sem senha, e informa as caixas.
            </p>
          </div>
          <div className="space-y-1.5">
            <ClipboardList className="h-5 w-5 text-primary" />
            <h2 className="text-base font-semibold text-foreground">Grade, PDF e Excel</h2>
            <p className="text-sm text-muted-foreground">
              Visualize todas as lojas lado a lado, encerre a rodada e baixe PDF ou Excel.
            </p>
          </div>
        </div>
      </section>

      <footer className="mx-auto w-full max-w-4xl border-t border-border pt-4 text-xs text-muted-foreground">
        Nilo Atacadista · Painel de Sugestões de Pedido
      </footer>
    </main>
  );
}
