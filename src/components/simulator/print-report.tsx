import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from "recharts";
import { brl, num, type ExtraConfig, type SimulationResult, type System } from "@/lib/amortization";

const NAVY = "#2b3a63";
const GREEN = "#0f8a5f";

interface PrintReportProps {
  clientName: string;
  principal: number;
  annualRate: number;
  months: number;
  system: System;
  indexer: "NONE" | "TR";
  caixaInstallment: number;
  caixaMonths: number;
  caixaTotal: number;
  manual: ExtraConfig;
  fgts: ExtraConfig;
  overrides: Record<number, number>;
  result: SimulationResult;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-dotted border-[#c9d2e3] py-1">
      <span className="text-[10px] uppercase tracking-wide text-[#5a6685]">{label}</span>
      <span className="text-[11px] font-semibold tabular-nums text-[#1a2440]">{value}</span>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-4" style={{ breakInside: "avoid" }}>
      <h2
        className="mb-2 text-[11px] font-bold uppercase tracking-[0.12em]"
        style={{ color: NAVY, borderBottom: `2px solid ${NAVY}`, paddingBottom: 3 }}
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

const HEADERS = [
  "Mês",
  "Saldo inicial",
  "Juros",
  "Amortização",
  "Parcela",
  "Aportes",
  "Saldo final",
];

function ScheduleRows({ rows }: { rows: SimulationResult["schedule"] }) {
  return (
    <table className="w-full border-collapse text-[9px] tabular-nums">
      <thead>
        <tr style={{ background: NAVY, color: "#fff" }}>
          {HEADERS.map((h) => (
            <th key={h} className="px-2 py-1 text-right font-semibold first:text-left">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.month} className="border-b border-[#e4e9f3]">
            <td className="px-2 py-[2px] text-left font-semibold">{r.month}</td>
            <td className="px-2 py-[2px] text-right">{brl(r.openingBalance)}</td>
            <td className="px-2 py-[2px] text-right">{brl(r.interest)}</td>
            <td className="px-2 py-[2px] text-right">{brl(r.amortization)}</td>
            <td className="px-2 py-[2px] text-right">{brl(r.installment)}</td>
            <td className="px-2 py-[2px] text-right" style={{ color: GREEN }}>
              {r.extra > 0 ? brl(r.extra) : "—"}
            </td>
            <td className="px-2 py-[2px] text-right">{brl(r.balance)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function extraLabel(c: ExtraConfig) {
  if (!c.enabled || c.amount <= 0) return "Não utilizado";
  const until = c.untilMonth != null ? ` até o mês ${c.untilMonth}` : "";
  return `${brl(c.amount)} a cada ${c.everyMonths} meses, a partir do mês ${c.startMonth}${until}`;
}

export function PrintReport({
  clientName,
  principal,
  annualRate,
  months,
  system,
  indexer,
  caixaInstallment,
  caixaMonths,
  caixaTotal,
  manual,
  fgts,
  overrides,
  result,
}: PrintReportProps) {
  const hasExtras = result.totalExtra > 0;
  const chartLength = Math.max(result.baseline.length, result.schedule.length);
  const chartData = Array.from({ length: chartLength + 1 }, (_, idx) => ({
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

  const yearly = result.schedule.filter(
    (r) => r.month % 12 === 0 || r.month === 1 || r.month === result.schedule.length,
  );
  const ROWS_PER_PAGE = 46;
  const pages: SimulationResult["schedule"][] = [];
  for (let i = 0; i < result.schedule.length; i += ROWS_PER_PAGE) {
    pages.push(result.schedule.slice(i, i + ROWS_PER_PAGE));
  }

  const overrideMonths = Object.keys(overrides)
    .map(Number)
    .sort((a, b) => a - b);

  const today = new Date().toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="hidden print:block" style={{ color: "#1a2440", printColorAdjust: "exact" }}>
      <header
        className="flex items-start justify-between gap-6 rounded-md px-5 py-4"
        style={{ background: NAVY, color: "#fff" }}
      >
        <div>
          <h1 className="font-display text-base font-semibold leading-tight">
            Simulador de Financiamento — Felipe Mesquita
          </h1>
          <p className="mt-0.5 text-[10px] opacity-80">
            @felipemesquita.imoveis · MCMV e crédito imobiliário
          </p>
        </div>
        <div className="text-right">
          {clientName ? (
            <>
              <p className="text-[9px] uppercase tracking-wider opacity-70">Cliente</p>
              <p className="text-[12px] font-semibold">{clientName}</p>
            </>
          ) : null}
          <p className="mt-1 text-[9px] opacity-70">Simulação de {today}</p>
        </div>
      </header>

      <Section title="Parâmetros do financiamento">
        <div className="grid grid-cols-2 gap-x-8">
          <Row label="Valor financiado" value={brl(principal)} />
          <Row label="Taxa de juros" value={`${num(annualRate, 2)}% a.a.`} />
          <Row label="Prazo" value={`${months} meses (${num(months / 12, 1)} anos)`} />
          <Row label="Sistema de amortização" value={system} />
          <Row label="Indexador (informativo)" value={indexer === "TR" ? "TR" : "Sem indexador"} />
          <Row
            label="Taxa mensal equivalente"
            value={`${num(result.monthlyRate * 100, 4)}%`}
          />
          <Row label="Parcelas do contrato" value={`${result.baseline.length}`} />
        </div>
      </Section>

      <Section title="Simulação Matemática — resultados estimados">
        <p className="mb-2 text-[10px] text-[#5a6685]">
          Estimativa calculada exclusivamente com base nos parâmetros informados.
        </p>
        <div className="grid grid-cols-2 gap-x-8">
          <Row
            label={system === "PRICE" ? "Parcela fixa" : "1ª parcela"}
            value={brl(result.baseline[0]?.installment ?? 0)}
          />
          <Row
            label="Última parcela"
            value={brl(result.baseline[result.baseline.length - 1]?.installment ?? 0)}
          />
          <Row label="Total estimado de juros" value={brl(result.baseTotalInterest)} />
          <Row label="Total estimado das parcelas" value={brl(result.baseTotalPaid)} />
        </div>
        <p className="mt-2 text-[9px] text-[#5a6685]">
          Os totais acima são estimativas matemáticas e não representam valores definitivos de contrato.
        </p>
      </Section>

      <div className="mt-3 rounded-md border border-[#c9d2e3] bg-[#f2f4f8] px-3 py-2 text-[9px] leading-relaxed text-[#46526f]" style={{ breakInside: "avoid" }}>
        <p>
          Esta é uma simulação educativa baseada nos parâmetros informados. Os valores reais podem
          variar conforme TR, seguros, tarifas, data da amortização e condições do contrato. A
          simulação não substitui a proposta ou o cálculo oficial da instituição financeira.
        </p>
        {indexer === "TR" ? (
          <p className="mt-1 font-semibold text-[#1a2440]">
            Valores não incluem correção pela TR — a taxa TR pode alterar o saldo devedor e os
            valores reais ao longo do contrato.
          </p>
        ) : null}
      </div>

      {caixaInstallment > 0 || caixaMonths > 0 || caixaTotal > 0 ? (
        <Section title="Referência da Simulação Caixa — valores informados manualmente">
          <div className="grid grid-cols-3 gap-x-6">
            <Row label="Parcela" value={caixaInstallment > 0 ? brl(caixaInstallment) : "Não informado"} />
            <Row label="Prazo" value={caixaMonths > 0 ? `${caixaMonths} meses` : "Não informado"} />
            <Row label="Total" value={caixaTotal > 0 ? brl(caixaTotal) : "Não informado"} />
          </div>
          <p className="mt-1 text-[9px] text-[#5a6685]">
            Referência comparativa; estes valores não foram calculados por este simulador.
          </p>
        </Section>
      ) : null}

      <Section title="Amortização extraordinária">
        <div className="grid grid-cols-1 gap-x-8">
          <Row label="Aportes manuais" value={extraLabel(manual)} />
          <Row label="Aportes de FGTS" value={extraLabel(fgts)} />
          {overrideMonths.length > 0 ? (
            <Row
              label="Aportes avulsos"
              value={overrideMonths
                .map((m) => `mês ${m}: ${brl(overrides[m] ?? 0)}`)
                .join(" · ")}
            />
          ) : null}
        </div>

        {hasExtras ? (
          <div className="mt-3 grid grid-cols-2 gap-x-8">
            <Row label="Total amortizado" value={brl(result.totalExtra)} />
            <Row
              label="Sendo manual / FGTS"
              value={`${brl(result.totalManual)} / ${brl(result.totalFgts)}`}
            />
            <Row
              label="Economia em juros"
              value={`${brl(result.interestSaved)} (${num(result.interestSavedPct, 1)}%)`}
            />
            <Row
              label="Economia no total a pagar"
              value={`${num(result.totalPaidSavedPct, 1)}%`}
            />
            <Row label="Novo prazo de quitação" value={`${result.newTerm} meses`} />
            <Row
              label="Parcelas a menos"
              value={`${result.monthsSaved} (${num(result.monthsSaved / 12, 1)} anos)`}
            />
            <Row label="Novo total de juros" value={brl(result.totalInterest)} />
            <Row label="Novo total pago" value={brl(result.totalPaid)} />
          </div>
        ) : (
          <p className="mt-2 text-[11px] text-[#5a6685]">
            Nenhum aporte extraordinário configurado nesta simulação.
          </p>
        )}
      </Section>

      <Section title="Evolução do saldo devedor">
        <LineChart
          width={700}
          height={260}
          data={chartData}
          margin={{ top: 12, right: 16, left: 4, bottom: 4 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#d9e0ee" vertical={false} />
          <XAxis
            dataKey="month"
            tick={{ fontSize: 9, fill: "#5a6685" }}
            tickLine={false}
            axisLine={{ stroke: "#d9e0ee" }}
          />
          <YAxis
            tick={{ fontSize: 9, fill: "#5a6685" }}
            tickLine={false}
            axisLine={false}
            width={56}
            tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
          />
          {result.monthsSaved > 0 ? (
            <ReferenceLine
              x={result.schedule.length}
              stroke={GREEN}
              strokeDasharray="4 4"
              label={{
                value: `Quitado no mês ${result.schedule.length}`,
                position: "top",
                fontSize: 9,
                fill: GREEN,
              }}
            />
          ) : null}
          <Line
            type="monotone"
            dataKey="sem"
            stroke={NAVY}
            strokeWidth={1.6}
            dot={false}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="com"
            stroke={GREEN}
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
        <div className="mt-1 flex gap-5 text-[9px] text-[#5a6685]">
          <span>— Saldo sem amortização (azul marinho)</span>
          <span>— Saldo com amortização (verde)</span>
        </div>
      </Section>

      <Section title="Parcelas-chave">
        <div className="grid grid-cols-2 gap-x-8">
          <Row label="1ª parcela (com aportes)" value={brl(result.firstInstallment)} />
          <Row label="Última parcela paga" value={brl(result.lastInstallment)} />
          <Row label="Mês de quitação" value={`${result.newTerm}`} />
          <Row
            label="Mês de quitação original"
            value={`${result.baseline.length}`}
          />
        </div>
      </Section>

      <Section title="Resumo da tabela de parcelas (anual)">
        <ScheduleRows rows={yearly} />
        <p className="mt-1 text-[9px] text-[#5a6685]">
          Linhas exibidas: 1º mês, cada 12º mês e o mês de quitação. Tabela completa nas páginas
          seguintes.
        </p>
      </Section>

      {pages.map((rows, i) => (
        <section key={i} style={{ breakBefore: "page", pageBreakBefore: "always" }}>
          <h2
            className="mb-2 mt-4 text-[11px] font-bold uppercase tracking-[0.12em]"
            style={{ color: NAVY, borderBottom: `2px solid ${NAVY}`, paddingBottom: 3 }}
          >
            Tabela completa de parcelas — meses {rows[0]?.month} a {rows[rows.length - 1]?.month}{" "}
            (página {i + 1} de {pages.length})
          </h2>
          <ScheduleRows rows={rows} />
        </section>
      ))}

      <footer className="mt-5 border-t border-[#c9d2e3] pt-2 text-center text-[9px] text-[#5a6685]">
        Felipe Mesquita · @felipemesquita.imoveis — Simulação matemática gerada em {today}.
        Esta simulação não substitui a proposta ou o cálculo oficial da instituição financeira.
      </footer>
    </div>
  );
}
