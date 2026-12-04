import { CurrencyInput } from "./field";
import { brl, type SimulationResult } from "@/lib/amortization";

interface ScheduleTableProps {
  result: SimulationResult;
  overrides: Record<number, number>;
  onOverride: (month: number, value: number | null) => void;
}

export function ScheduleTable({ result, overrides, onOverride }: ScheduleTableProps) {
  return (
    <div className="max-h-[560px] overflow-auto rounded-lg border border-border">
      <table className="w-full min-w-[880px] border-collapse text-sm">
        <thead className="sticky top-0 z-10 bg-primary text-primary-foreground">
          <tr className="text-left text-[11px] uppercase tracking-wider">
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
          {result.schedule.map((row) => {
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
                    value={overridden ? (overrides[row.month] as number) : row.extra}
                    onChange={(v) => onOverride(row.month, v === 0 && !overridden ? null : v)}
                    className={`h-8 w-32 text-right text-xs tabular-nums ${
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
  );
}
