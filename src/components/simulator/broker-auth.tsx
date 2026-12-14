import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { LogIn, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getSupabase, supabaseConfigured } from "@/lib/supabase-client";

/** Usuário logado (ou null). A calculadora não depende disto para funcionar. */
export function useBrokerUser(): { user: User | null; ready: boolean } {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      setReady(true);
      return;
    }
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setUser(data.session?.user ?? null);
      setReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setReady(true);
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  return { user, ready };
}

interface BrokerAuthDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Para onde voltar após Google/link mágico (ex.: "/" ou "/corretor"). */
  redirectPath?: string;
  /** Contexto exibido no topo (ex.: salvar a simulação atual). */
  reason?: string;
}

export function BrokerAuthDialog({
  open,
  onOpenChange,
  redirectPath = "/",
  reason,
}: BrokerAuthDialogProps) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");

  const redirectTo = () => `${window.location.origin}${redirectPath}`;

  const signInWithGoogle = async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    setStatus("sending");
    setErrorMessage("");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: redirectTo() },
    });
    if (error) {
      setStatus("error");
      setErrorMessage(
        "Não foi possível abrir o login com Google agora. Tente o link por e-mail abaixo.",
      );
    }
  };

  const sendMagicLink = async () => {
    const supabase = getSupabase();
    if (!supabase || !email.includes("@")) return;
    setStatus("sending");
    setErrorMessage("");
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: redirectTo() },
    });
    if (error) {
      setStatus("error");
      setErrorMessage("Não foi possível enviar o link agora. Confira o e-mail e tente de novo.");
    } else {
      setStatus("sent");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-display">Área do corretor</DialogTitle>
          <DialogDescription>
            {reason ??
              "Entre para salvar simulações e rever depois. A calculadora continua aberta, sem login."}
          </DialogDescription>
        </DialogHeader>

        {!supabaseConfigured ? (
          <p className="rounded-md border border-border bg-muted p-3 text-sm text-muted-foreground">
            O login ainda está sendo configurado. A calculadora segue funcionando normalmente, sem
            conta.
          </p>
        ) : status === "sent" ? (
          <p className="rounded-md border border-border bg-muted p-3 text-sm text-foreground">
            Link enviado para <strong>{email}</strong>. Abra seu e-mail e clique no link para entrar
            — sem senha.
          </p>
        ) : (
          <div className="space-y-4">
            <Button
              type="button"
              className="min-h-11 w-full whitespace-normal text-center leading-tight"
              onClick={signInWithGoogle}
              disabled={status === "sending"}
            >
              <LogIn className="mr-2 h-4 w-4 shrink-0" /> Continuar com Google
            </Button>

            <div className="flex items-center gap-3 text-xs uppercase tracking-wider text-muted-foreground">
              <span className="h-px flex-1 bg-border" /> ou por e-mail{" "}
              <span className="h-px flex-1 bg-border" />
            </div>

            <div className="space-y-2">
              <Label htmlFor="broker-email">Seu e-mail</Label>
              <Input
                id="broker-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="voce@exemplo.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-11"
              />
              <Button
                type="button"
                variant="outline"
                className="min-h-11 w-full whitespace-normal text-center leading-tight"
                onClick={sendMagicLink}
                disabled={status === "sending" || !email.includes("@")}
              >
                <Mail className="mr-2 h-4 w-4 shrink-0" />
                {status === "sending" ? "Enviando…" : "Receber link de entrada"}
              </Button>
              <p className="text-xs text-muted-foreground">
                Sem senha: você recebe um link no e-mail e entra clicando nele.
              </p>
            </div>

            {status === "error" ? (
              <p className="text-sm font-medium text-destructive">{errorMessage}</p>
            ) : null}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
