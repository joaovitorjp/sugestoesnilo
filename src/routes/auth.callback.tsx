import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { sanitizeNextPath } from "@/lib/auth-flow";

const PENDING_PATH_KEY = "nilo.auth.next";

export const Route = createFileRoute("/auth/callback")({
  validateSearch: (search: Record<string, unknown>) =>
    typeof search["next"] === "string" ? { next: sanitizeNextPath(search["next"]) } : {},
  head: () => ({
    meta: [
      { title: "Concluindo acesso — Nilo Atacadista" },
      { name: "description", content: "Confirmação segura de acesso ao painel do Nilo Atacadista." },
      { property: "og:title", content: "Concluindo acesso — Nilo Atacadista" },
      { property: "og:description", content: "Confirmação segura de acesso ao painel do Nilo Atacadista." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthCallbackPage,
});

function AuthCallbackPage() {
  const navigate = useNavigate();
  const next = sanitizeNextPath(Route.useSearch().next);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const pending = window.sessionStorage.getItem(PENDING_PATH_KEY);
    const destination = sanitizeNextPath(pending, next);

    async function complete() {
      if (!active) return;
      attempts += 1;
      const { data } = await supabase.auth.getUser();
      if (!active) return;
      if (data.user) {
        window.sessionStorage.removeItem(PENDING_PATH_KEY);
        navigate({ href: destination, replace: true });
        return;
      }
      if (attempts >= 10) {
        setFailed(true);
        return;
      }
      timer = setTimeout(complete, 500);
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") void complete();
    });
    void complete();

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      subscription.unsubscribe();
    };
  }, [navigate, next]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm rounded-lg border border-border bg-card p-6 text-center shadow-xs">
        <BrandLogo className="mx-auto max-h-14 max-w-56" />
        {failed ? (
          <>
            <h1 className="mt-6 text-lg font-bold text-foreground">Não foi possível concluir o acesso</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              O link pode ter expirado. Volte ao acesso e tente novamente.
            </p>
            <Button asChild className="mt-5 w-full">
              <Link to="/auth">Voltar para o login</Link>
            </Button>
          </>
        ) : (
          <>
            <h1 className="mt-6 text-lg font-bold text-foreground">Concluindo seu acesso...</h1>
            <p className="mt-2 text-sm text-muted-foreground">Aguarde enquanto confirmamos sua sessão.</p>
          </>
        )}
      </div>
    </main>
  );
}
