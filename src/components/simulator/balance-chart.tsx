import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { brl, type SimulationResult } from "@/lib/amortization";

export function BalanceChart({ result }: { result: SimulationResult }) {
  const length = Math.max(result.baseline.length, result.schedule.length);
  const data = Array.from({ length: length + 1 }, (_, idx) => ({
    month: idx,
    sem:
      idx === 0
        ? (result.baseline[0]?.openingBalance ?? 0)
        : (result.baseline[idx - 1]?.balance ?? 0),
    com:
      idx === 0
        ? (result.schedule[0]?.openingBalance ?? 0)
        : idx <= result.schedule.length
          ? (result.schedule[idx - 1]?.balance ?? 0)
          : 0,
  }));

  const payoff = result.schedule.length;
  const shortened = result.monthsSaved > 0;

  return (
    <div className="flex h-[340px] w-full flex-col">
      <div className="min-h-0 flex-1">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="month"
            tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
            tickLine={false}
            axisLine={{ stroke: "var(--border)" }}
            label={{
              value: "Mês",
              position: "insideBottomRight",
              offset: -2,
              fontSize: 12,
              fill: "var(--muted-foreground)",
            }}
          />
          <YAxis
            tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
            tickLine={false}
            axisLine={false}
            width={72}
            tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
          />
          <Tooltip
            formatter={(v: number, name) => [brl(v), name === "sem" ? "Sem aportes" : "Com aportes"]}
            labelFormatter={(l) => `Mês ${l}`}
            contentStyle={{
              borderRadius: 8,
              border: "1px solid var(--border)",
              fontSize: 12,
              fontFamily: "var(--font-sans)",
            }}
          />
          {shortened ? (
            <ReferenceLine
              x={payoff}
              stroke="var(--success)"
              strokeDasharray="4 4"
              label={{
                value: `Quitado no mês ${payoff}`,
                position: "top",
                fontSize: 12,
                fill: "var(--success)",
              }}
            />
          ) : null}
          <Line
            type="monotone"
            dataKey="sem"
            name="sem"
            stroke="var(--chart-1)"
            strokeWidth={2}
            dot={false}
          />
          <Line
            type="monotone"
            dataKey="com"
            name="com"
            stroke="var(--success)"
            strokeWidth={2.5}
            dot={false}
          />
        </LineChart>
      </ResponsiveContainer>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-4 pt-3 text-xs font-medium text-foreground/80">
        <span className="flex items-center gap-2">
          <span className="h-0.5 w-5 rounded bg-chart-1" /> Saldo sem amortização
        </span>
        <span className="flex items-center gap-2">
          <span className="h-0.5 w-5 rounded bg-success" /> Saldo com amortização
        </span>
      </div>
    </div>
  );
}
