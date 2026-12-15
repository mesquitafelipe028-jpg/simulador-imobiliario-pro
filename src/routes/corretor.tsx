import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Building2, Download, FolderOpen, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { brl, num } from "@/lib/amortization";
import { deliverExportFile, exportFileName } from "@/lib/export-file";
import {
  deleteSavedSimulation,
  exportSavedSimulations,
  importSavedSimulations,
  listSavedSimulations,
  simulationToCalculatorParams,
  type SavedSimulation,
} from "@/lib/saved-simulations";

export const Route = createFileRoute("/corretor")({
  head: () => ({
    meta: [
      { title: "Minhas simulações — CabeNoBolso" },
      {
        name: "description",
        content: "Suas simulações salvas neste aparelho no CabeNoBolso.",
      },
    ],
  }),
  component: SavedSimulationsPage,
});

function SavedSimulationsPage() {
  const [simulations, setSimulations] = useState<SavedSimulation[] | null>(null);
  const [message, setMessage] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSimulations(listSavedSimulations());
  }, []);

  const remove = (sim: SavedSimulation) => {
    if (!window.confirm(`Excluir a simulação de ${sim.clientName || "cliente sem nome"}?`)) return;
    try {
      setSimulations(deleteSavedSimulation(sim.id));
      setMessage("Simulação excluída deste aparelho.");
    } catch {
      setMessage("Não foi possível excluir agora. Tente de novo.");
    }
  };

  const exportFile = async () => {
    const outcome = await deliverExportFile({
      content: exportSavedSimulations(),
      fileName: exportFileName(),
    });
    setMessage(
      outcome === "shared"
        ? "Arquivo pronto: salve em Arquivos, WhatsApp ou Drive para importar em outro aparelho."
        : outcome === "downloaded"
          ? "Arquivo exportado. Guarde ele para importar em outro aparelho."
          : outcome === "copied"
            ? "Não deu para gerar o arquivo aqui, então copiei o conteúdo: cole num arquivo .json para importar depois."
            : outcome === "cancelled"
              ? "Exportação cancelada. Suas simulações continuam salvas neste aparelho."
              : "Não foi possível exportar agora. Tente de novo.",
    );
  };

  const importFile = async (file: File) => {
    try {
      const imported = importSavedSimulations(await file.text());
      setSimulations(listSavedSimulations());
      setMessage(
        imported > 0
          ? `${imported} ${imported === 1 ? "simulação importada" : "simulações importadas"} para este aparelho.`
          : "Nenhuma simulação nova nesse arquivo (as que ele traz já estão aqui).",
      );
    } catch {
      setMessage("Esse arquivo não foi reconhecido. Use o arquivo exportado pelo CabeNoBolso.");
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
                Minhas simulações
              </h1>
              <p className="break-words text-xs opacity-85">
                CabeNoBolso · por Felipe Mesquita · @felipebragademesquita
              </p>
            </div>
          </div>
          <div className="w-full lg:w-auto">
            <Button
              asChild
              variant="secondary"
              className="min-h-11 w-full min-w-0 whitespace-normal px-2 text-center leading-tight lg:w-auto"
            >
              <Link to="/">
                <ArrowLeft className="mr-2 h-4 w-4 shrink-0" /> Voltar à calculadora
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-6 px-4 py-7 sm:px-5 [&>*]:min-w-0">
        <p className="text-sm text-muted-foreground">
          Sem login: as simulações ficam salvas só neste aparelho/navegador — se trocar de celular
          ou limpar o navegador, elas somem. Para levar para outro aparelho, exporte o arquivo
          abaixo.
        </p>

        <div className="grid grid-cols-2 gap-3 sm:flex">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full min-w-0 whitespace-normal px-2 text-center leading-tight sm:w-auto"
            onClick={() => void exportFile()}
            disabled={!simulations || simulations.length === 0}
          >
            <Download className="mr-2 h-4 w-4 shrink-0" /> Exportar simulações
          </Button>
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full min-w-0 whitespace-normal px-2 text-center leading-tight sm:w-auto"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="mr-2 h-4 w-4 shrink-0" /> Importar de outro aparelho
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="Arquivo de simulações exportado pelo CabeNoBolso"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void importFile(file);
            }}
          />
        </div>

        {message ? (
          <p className="rounded-md border border-border bg-muted p-3 text-sm font-medium text-foreground">
            {message}
          </p>
        ) : null}

        {simulations === null ? (
          <p className="text-sm text-muted-foreground">Carregando simulações…</p>
        ) : simulations.length === 0 ? (
          <section className="card-elevated p-4 sm:p-5">
            <h2 className="font-display text-base font-semibold">Nenhuma simulação salva</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Faça uma simulação na calculadora e toque em “Salvar simulação”. Ela fica guardada
              neste aparelho para você reabrir quando quiser — sem precisar entrar com conta
              nenhuma.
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
                      {sim.createdAt ? new Date(sim.createdAt).toLocaleDateString("pt-BR") : "—"}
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
                    <dt className="text-xs uppercase tracking-wider text-muted-foreground">Taxa</dt>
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
                <div className="mt-4 grid grid-cols-2 gap-3 sm:flex">
                  <Button
                    asChild
                    className="min-h-11 w-full min-w-0 whitespace-normal px-2 text-center leading-tight sm:w-auto"
                  >
                    <a href={`/?${simulationToCalculatorParams(sim).toString()}`}>
                      <FolderOpen className="mr-2 h-4 w-4 shrink-0" /> Abrir na calculadora
                    </a>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 w-full min-w-0 whitespace-normal px-2 text-center leading-tight text-destructive sm:w-auto"
                    onClick={() => remove(sim)}
                  >
                    <Trash2 className="mr-2 h-4 w-4 shrink-0" /> Excluir
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <footer className="border-t border-border pt-4 text-center text-xs font-medium text-foreground/70">
          CabeNoBolso · por Felipe Mesquita · @felipebragademesquita — valores simulados, sujeitos à
          análise da instituição financeira.
        </footer>
      </div>
    </main>
  );
}
