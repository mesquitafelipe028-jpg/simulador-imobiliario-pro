import { brl, num, type SimulationResult } from "@/lib/amortization";

function Stat({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "success" | "primary";
}) {
  const toneClass =
    tone === "success" ? "text-success" : tone === "primary" ? "text-primary" : "text-foreground";
  return (
    <div className="card-elevated p-4 print-block">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p
        className={`mt-1 break-words font-display text-lg font-semibold tabular-nums sm:text-xl ${toneClass}`}
      >
        {value}
      </p>
      {hint ? <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function ImpactPanel({ result }: { result: SimulationResult }) {
  const hasExtras = result.totalExtra > 0;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-base font-semibold text-foreground">
          Simulação Matemática
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Estimativa calculada exclusivamente com base nos parâmetros informados.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Taxa mensal equivalente"
          value={`${num(result.monthlyRate * 100, 4)}%`}
          hint="Equivalente composta da taxa anual"
        />
        <Stat
          label="1ª parcela"
          value={brl(result.firstInstallment)}
          hint={`Última: ${brl(result.lastInstallment)}`}
        />
        <Stat
          label="Total estimado de juros"
          value={brl(result.baseTotalInterest)}
          hint={`Estimativa matemática · ${result.baseline.length} parcelas`}
        />
        <Stat
          label="Total estimado das parcelas"
          value={brl(result.baseTotalPaid)}
          hint="Não representa valor definitivo de contrato"
          tone="primary"
        />
      </div>

      <div className="rounded-lg border border-border bg-primary p-4 text-primary-foreground print-block sm:p-5">
        <h3 className="font-display text-sm font-semibold uppercase tracking-wider opacity-80">
          Impacto das amortizações
        </h3>
        {hasExtras ? (
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-xs opacity-85">Total amortizado</p>
              <p className="break-words font-display text-xl font-semibold tabular-nums sm:text-2xl">
                {brl(result.totalExtra)}
              </p>
              <p className="mt-1 text-xs opacity-85">
                Manual {brl(result.totalManual)} · FGTS {brl(result.totalFgts)}
              </p>
            </div>
            <div>
              <p className="text-xs opacity-85">Economia em juros</p>
              <p className="break-words font-display text-xl font-semibold tabular-nums sm:text-2xl text-success-soft">
                {brl(result.interestSaved)}
              </p>
              <p className="mt-1 text-xs opacity-85">
                {num(result.interestSavedPct, 1)}% menos juros
              </p>
            </div>
            <div>
              <p className="text-xs opacity-85">Novo prazo de quitação</p>
              <p className="break-words font-display text-xl font-semibold tabular-nums sm:text-2xl">
                {result.newTerm} meses
              </p>
              <p className="mt-1 text-xs opacity-85">
                {result.monthsSaved} parcelas a menos ({num(result.monthsSaved / 12, 1)} anos)
              </p>
            </div>
            <div>
              <p className="text-xs opacity-85">Economia no total a pagar</p>
              <p className="break-words font-display text-xl font-semibold tabular-nums sm:text-2xl">
                {num(result.totalPaidSavedPct, 1)}%
              </p>
              <p className="mt-1 text-xs opacity-85">Novo total: {brl(result.totalPaid)}</p>
            </div>
          </div>
        ) : (
          <div className="mt-4 rounded-lg border border-dashed border-primary-foreground/40 p-4">
            <p className="text-sm font-medium">Quer ver quanto dá para economizar amortizando?</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm opacity-85">
              <li>Ative os aportes manuais ou de FGTS logo abaixo.</li>
              <li>Informe o valor e de quanto em quanto tempo.</li>
              <li>A economia de juros e o novo prazo aparecem aqui na hora.</li>
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
