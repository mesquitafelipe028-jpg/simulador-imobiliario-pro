import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Building2, FolderOpen, LogOut, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrokerAuthDialog, useBrokerUser } from "@/components/simulator/broker-auth";
import { brl, num } from "@/lib/amortization";
import {
  deleteSavedSimulation,
  listSavedSimulations,
  simulationToCalculatorParams,
  type SavedSimulation,
} from "@/lib/saved-simulations";
import { getSupabase } from "@/lib/supabase-client";

export const Route = createFileRoute("/corretor")({
  head: () => ({
    meta: [
      { title: "Área do corretor — CabeNoBolso" },
      {
        name: "description",
        content: "Suas simulações salvas no CabeNoBolso.",
      },
    ],
  }),
  component: BrokerPage,
});

function BrokerPage() {
  const { user, ready } = useBrokerUser();
  const [authOpen, setAuthOpen] = useState(false);
  const [simulations, setSimulations] = useState<SavedSimulation[] | null>(null);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    setError("");
    try {
      setSimulations(await listSavedSimulations(supabase));
    } catch {
      setError("Não foi possível carregar suas simulações agora. Tente recarregar a página.");
    }
  }, []);

  useEffect(() => {
    if (user) void load();
    else setSimulations(null);
  }, [user, load]);

  const signOut = async () => {
    const supabase = getSupabase();
    if (supabase) await supabase.auth.signOut();
    setSimulations(null);
  };

  const remove = async (sim: SavedSimulation) => {
    const supabase = getSupabase();
    if (!supabase) return;
    if (!window.confirm(`Excluir a simulação de ${sim.clientName || "cliente sem nome"}?`)) return;
    setDeletingId(sim.id);
    try {
      await deleteSavedSimulation(supabase, sim.id);
      setSimulations((prev) => (prev ?? []).filter((s) => s.id !== sim.id));
    } catch {
      setError("Não foi possível excluir agora. Tente de novo.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <main className="min-h-screen bg-background pb-16">
      <header className="border-b border-border bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-5 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-3 sm:items-center">
            <span className="shrink-0 rounded-md bg-gold/20 p-2 text-gold">
              <Building2 className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="break-words font-display text-lg font-semibold leading-tight">
                Área do corretor
              </h1>
              <p className="break-words text-xs opacity-85">
                CabeNoBolso · por Felipe Mesquita · @felipebragademesquita
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              asChild
              variant="secondary"
              className="min-h-11 min-w-0 flex-1 whitespace-normal text-center leading-tight lg:flex-none"
            >
              <Link to="/">
                <ArrowLeft className="mr-2 h-4 w-4 shrink-0" /> Voltar à calculadora
              </Link>
            </Button>
            {user ? (
              <Button
                type="button"
                variant="outline"
                className="min-h-11 min-w-0 flex-1 whitespace-normal text-center leading-tight lg:flex-none"
                onClick={signOut}
              >
                <LogOut className="mr-2 h-4 w-4 shrink-0" /> Sair da conta
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-6 px-4 py-7 sm:px-5 [&>*]:min-w-0">
        {!ready ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : !user ? (
          <section className="card-elevated p-4 sm:p-5">
            <h2 className="font-display text-base font-semibold">Suas simulações salvas</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Entre com Google ou pelo link no e-mail para ver e salvar simulações. A calculadora
              continua aberta para todo mundo, sem login.
            </p>
            <Button
              type="button"
              className="mt-4 min-h-11 w-full whitespace-normal text-center leading-tight sm:w-auto"
              onClick={() => setAuthOpen(true)}
            >
              Entrar na Área do corretor
            </Button>
          </section>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Conectado como{" "}
              <span className="font-semibold text-foreground">{user.email ?? "corretor"}</span>
            </p>
            {error ? <p className="text-sm font-medium text-destructive">{error}</p> : null}
            {simulations === null ? (
              <p className="text-sm text-muted-foreground">Carregando simulações…</p>
            ) : simulations.length === 0 ? (
              <section className="card-elevated p-4 sm:p-5">
                <h2 className="font-display text-base font-semibold">Nenhuma simulação salva</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Faça uma simulação na calculadora e toque em “Salvar simulação”. Ela aparece aqui
                  para você reabrir quando quiser.
                </p>
                <Button
                  asChild
                  className="mt-4 min-h-11 w-full whitespace-normal text-center leading-tight sm:w-auto"
                >
                  <Link to="/">Abrir a calculadora</Link>
                </Button>
              </section>
            ) : (
              <ul className="space-y-4">
                {simulations.map((sim) => (
                  <li key={sim.id} className="card-elevated p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="break-words font-display text-base font-semibold">
                          {sim.clientName || "Cliente sem nome"}
                        </h2>
                        <p className="text-xs text-muted-foreground">
                          Salva em{" "}
                          {sim.createdAt
                            ? new Date(sim.createdAt).toLocaleDateString("pt-BR")
                            : "—"}
                        </p>
                      </div>
                      <span className="text-sm text-muted-foreground">
                        1ª parcela{" "}
                        <strong className="font-display text-lg font-bold tabular-nums text-primary">
                          {brl(sim.firstInstallment)}
                        </strong>
                      </span>
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
                      <div>
                        <dt className="text-xs uppercase tracking-wider text-muted-foreground">
                          Imóvel
                        </dt>
                        <dd className="tabular-nums">{brl(sim.propertyValue)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs uppercase tracking-wider text-muted-foreground">
                          Financiado
                        </dt>
                        <dd className="tabular-nums">{brl(sim.financedAmount)}</dd>
                      </div>
                      <div>
                        <dt className="text-xs uppercase tracking-wider text-muted-foreground">
                          Taxa
                        </dt>
                        <dd className="tabular-nums">{num(sim.annualRate, 2)}% a.a.</dd>
                      </div>
                      <div>
                        <dt className="text-xs uppercase tracking-wider text-muted-foreground">
                          Prazo
                        </dt>
                        <dd className="tabular-nums">{sim.months} meses</dd>
                      </div>
                      <div>
                        <dt className="text-xs uppercase tracking-wider text-muted-foreground">
                          Sistema
                        </dt>
                        <dd>{sim.system}</dd>
                      </div>
                    </dl>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <Button
                        asChild
                        className="min-h-11 min-w-0 flex-1 whitespace-normal text-center leading-tight sm:flex-none"
                      >
                        <a href={`/?${simulationToCalculatorParams(sim).toString()}`}>
                          <FolderOpen className="mr-2 h-4 w-4 shrink-0" /> Abrir na calculadora
                        </a>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11 min-w-0 flex-1 whitespace-normal text-center leading-tight text-destructive sm:flex-none"
                        onClick={() => remove(sim)}
                        disabled={deletingId === sim.id}
                      >
                        <Trash2 className="mr-2 h-4 w-4 shrink-0" />
                        {deletingId === sim.id ? "Excluindo…" : "Excluir"}
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        <footer className="border-t border-border pt-4 text-center text-xs font-medium text-foreground/70">
          CabeNoBolso · por Felipe Mesquita · @felipebragademesquita — valores simulados, sujeitos à
          análise da instituição financeira.
        </footer>
      </div>

      <BrokerAuthDialog open={authOpen} onOpenChange={setAuthOpen} redirectPath="/corretor" />
    </main>
  );
}
