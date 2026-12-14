import { useState } from "react";
import { CurrencyInput } from "./field";
import { brl, type SimulationResult } from "@/lib/amortization";

interface ScheduleTableProps {
  result: SimulationResult;
  overrides: Record<number, number>;
  onOverride: (month: number, value: number | null) => void;
}

const INITIAL_ROWS = 24;

export function ScheduleTable({ result, overrides, onOverride }: ScheduleTableProps) {
  const [expanded, setExpanded] = useState(false);
  const visibleRows = expanded ? result.schedule : result.schedule.slice(0, INITIAL_ROWS);
  const hiddenCount = result.schedule.length - visibleRows.length;
  return (
    <>
      <p className="mb-2 text-xs text-muted-foreground sm:hidden">
        Arraste a tabela para o lado para ver todas as colunas.
      </p>
      <div className="max-h-[560px] max-w-full overflow-auto rounded-lg border border-border">
        <table className="w-full min-w-[880px] border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-primary text-primary-foreground">
            <tr className="text-left text-xs uppercase tracking-wider">
              <th className="px-3 py-2.5 font-semibold">Mês</th>
              <th className="px-3 py-2.5 text-right font-semibold">Saldo inicial</th>
              <th className="px-3 py-2.5 text-right font-semibold">Juros</th>
              <th className="px-3 py-2.5 text-right font-semibold">Amortização</th>
              <th className="px-3 py-2.5 text-right font-semibold">Parcela</th>
              <th className="px-3 py-2.5 text-right font-semibold">Parcela original</th>
              <th className="px-3 py-2.5 text-right font-semibold">Aporte avulso</th>
              <th className="px-3 py-2.5 text-right font-semibold">Saldo final</th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => {
              const base = result.baseline[row.month - 1];
              const overridden = overrides[row.month] != null;
              return (
                <tr
                  key={row.month}
                  className={`border-t border-border tabular-nums ${
                    row.extra > 0 ? "bg-success-soft/50" : "odd:bg-muted/40"
                  }`}
                >
                  <td className="px-3 py-1.5 font-semibold">{row.month}</td>
                  <td className="px-3 py-1.5 text-right">{brl(row.openingBalance)}</td>
                  <td className="px-3 py-1.5 text-right">{brl(row.interest)}</td>
                  <td className="px-3 py-1.5 text-right">{brl(row.amortization)}</td>
                  <td className="px-3 py-1.5 text-right font-semibold">{brl(row.installment)}</td>
                  <td className="px-3 py-1.5 text-right text-muted-foreground">
                    {base ? brl(base.installment) : "—"}
                  </td>
                  <td className="px-3 py-1 text-right">
                    <CurrencyInput
                      emptyWhenZero
                      value={overridden ? (overrides[row.month] as number) : 0}
                      onChange={(v) => onOverride(row.month, v === 0 ? null : v)}
                      className={`min-h-11 w-32 text-right text-sm tabular-nums ${
                        overridden ? "border-primary font-semibold text-primary" : ""
                      }`}
                    />
                  </td>
                  <td className="px-3 py-1.5 text-right">{brl(row.balance)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {hiddenCount > 0 || expanded ? (
        <button
          type="button"
          onClick={() => setExpanded((current) => !current)}
          className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-border bg-background px-4 text-sm font-semibold text-foreground hover:border-gold/60 hover:bg-muted sm:w-auto"
        >
          {expanded
            ? "Mostrar só os primeiros 24 meses"
            : `Ver todas as ${result.schedule.length} parcelas`}
        </button>
      ) : null}
    </>
  );
}
