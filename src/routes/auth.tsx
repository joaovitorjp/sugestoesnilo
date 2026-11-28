import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/BrandLogo";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { getAppUrl, sanitizeNextPath } from "@/lib/auth-flow";

export const Route = createFileRoute("/auth")({
  validateSearch: (search: Record<string, unknown>) =>
    typeof search["next"] === "string" ? { next: sanitizeNextPath(search["next"]) } : {},
  head: () => ({
    meta: [
      { title: "Entrar — Nilo Atacadista" },
      { name: "description", content: "Acesse o painel de compras do Nilo Atacadista." },
      { property: "og:title", content: "Entrar — Nilo Atacadista" },
      { property: "og:description", content: "Acesse o painel de compras do Nilo Atacadista." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const next = sanitizeNextPath(Route.useSearch().next);
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ href: next, replace: true });
    });
  }, [navigate, next]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      toast.error("Informe seu e-mail.");
      return;
    }
    if (mode !== "forgot" && password.length < 6) {
      toast.error("A senha deve ter pelo menos 6 caracteres.");
      return;
    }

    setLoading(true);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (error) {
          toast.error("E-mail ou senha inválidos.");
          return;
        }
        navigate({ href: next, replace: true });
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: getAppUrl(`/auth/callback?next=${encodeURIComponent(next)}`),
          },
        });
        if (error) {
          toast.error(error.message);
          return;
        }
        if (data.session) {
          navigate({ href: next, replace: true });
        } else {
          setNotice(
            "Cadastro criado! Verifique sua caixa de entrada e clique no link de confirmação para entrar.",
          );
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: getAppUrl("/reset-password"),
        });
        if (error) {
          toast.error(error.message);
          return;
        }
        setNotice("Enviamos um link de redefinição de senha para o seu e-mail.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleOAuth(provider: "google" | "lovable") {
    setLoading(true);
    try {
      window.sessionStorage.setItem("nilo.auth.next", next);
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: getAppUrl("/auth/callback"),
      });
      if (result.error) {
        toast.error("Não foi possível concluir o login.");
        return;
      }
      if (result.redirected) return;
      window.sessionStorage.removeItem("nilo.auth.next");
      navigate({ href: next, replace: true });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-sm rounded-lg border border-border bg-card p-6 shadow-xs">
        <div className="mb-6">
          <BrandLogo className="max-h-14 max-w-60" />
          <p className="mt-2 text-xs text-muted-foreground">Painel do Comprador</p>
        </div>

        {mode !== "forgot" && (
          <div className="mb-5 space-y-2.5">
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={() => handleOAuth("google")}
              className="h-10 w-full justify-center gap-2.5 border-[#747775] bg-[#FFFFFF] px-3 text-sm font-medium text-[#1F1F1F] hover:bg-[#F2F2F2]"
            >
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
                <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
              </svg>
              Continuar com Google
            </Button>

            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={() => handleOAuth("lovable")}
              className="h-10 w-full justify-center gap-2.5"
            >
              <LovableMark className="h-[18px] w-[18px]" />
              Continuar com Lovable
            </Button>

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-border" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-card px-2 text-muted-foreground">ou com e-mail</span>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">E-mail</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="comprador@niloatacadista.com.br"
            />
          </div>

          {mode !== "forgot" && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Senha</Label>
                {mode === "signin" && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode("forgot");
                      setNotice(null);
                    }}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Esqueci a senha
                  </button>
                )}
              </div>
              <Input
                id="password"
                type="password"
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          )}

          {notice && (
            <p className="rounded-md border border-border bg-accent px-3 py-2 text-xs text-accent-foreground">
              {notice}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={loading}>
            {mode === "signin"
              ? "Entrar"
              : mode === "signup"
                ? "Criar conta"
                : "Enviar link de redefinição"}
          </Button>
        </form>

        <div className="mt-5 text-center text-xs text-muted-foreground">
          {mode === "signin" ? (
            <>
              Primeiro acesso?{" "}
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setNotice(null);
                }}
                className="font-medium text-primary hover:underline"
              >
                Criar conta
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setNotice(null);
              }}
              className="font-medium text-primary hover:underline"
            >
              Voltar para o login
            </button>
          )}
        </div>
      </div>
    </main>
  );
}