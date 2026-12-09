import { useState } from "react";
import { AlertTriangle, Check, ClipboardCopy, Info, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { NumberField } from "@/components/simulator/field";
import { brl, num, type System } from "@/lib/amortization";
import {
  ITBI_REGISTRY_RATE,
  MCMV_DISCLAIMER,
  MCMV_VERDICT_LABEL,
  buildMcmvSummary,
  type McmvResult,
  type McmvVerdict,
} from "@/lib/mcmv";

const VERDICT_STYLE: Record<McmvVerdict, { badge: string; text: string }> = {
  cabe: {
    badge: "bg-emerald-600 text-white",
    text: "A parcela estimada fica dentro dos ~30% da renda. Vale avançar para a simulação oficial na Caixa.",
  },
  apertado: {
    badge: "bg-amber-500 text-white",
    text: "A parcela passa dos 30% da renda, mas ainda está até 35%. Dá para tentar, avaliando uma entrada maior ou um imóvel de menor valor.",
  },
  "nao-cabe": {
    badge: "bg-red-600 text-white",
    text: "A parcela passa de 35% da renda. Com esses valores, o financiamento fica pesado — vale buscar um imóvel de menor valor, aumentar a entrada ou compor renda.",
  },
  "fora-do-teto": {
    badge: "bg-red-600 text-white",
    text: "O valor do imóvel está acima do teto do MCMV para essa faixa de renda. O programa não cobre esse imóvel — vale avaliar outro imóvel ou financiamento fora do programa.",
  },
  "sem-dados": {
    badge: "bg-muted text-muted-foreground",
    text: "Preencha renda, valor do imóvel e entrada para ver o veredito.",
  },
};

function Row({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border/60 py-2.5 last:border-0">
      <div>
        <p className="text-sm text-muted-foreground">{label}</p>
        {hint ? <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{hint}</p> : null}
      </div>
      <p className="font-display text-base font-semibold tabular-nums text-foreground">{value}</p>
    </div>
  );
}

interface McmvPanelProps {
  grossIncome: number;
  downPayment: number;
  onGrossIncomeChange: (v: number) => void;
  onDownPaymentChange: (v: number) => void;
  propertyValue: number;
  firstInstallment: number;
  system: System;
  clientName: string;
  result: McmvResult;
  /** false quando a simulação está inválida (veredito e valores ficam pausados). */
  simulationValid: boolean;
}

export function McmvPanel({
  grossIncome,
  downPayment,
  onGrossIncomeChange,
  onDownPaymentChange,
  propertyValue,
  firstInstallment,
  system,
  clientName,
  result,
  simulationValid,
}: McmvPanelProps) {
  const [copied, setCopied] = useState(false);
  const verdictStyle = VERDICT_STYLE[result.verdict];

  const copySummary = async () => {
    const text = buildMcmvSummary({
      clientName: clientName || undefined,
      system,
      result,
      firstInstallment,
      propertyValue,
      grossIncome,
      downPayment,
    });
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };

  return (
    <section className="card-elevated space-y-5 p-5" aria-label="Modo MCMV — cabe no bolso">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-primary/10 p-2">
            <Wallet className="h-4 w-4 text-primary" />
          </span>
          <div>
            <h2 className="font-display text-base font-semibold text-foreground">
              Modo MCMV — Cabe no bolso
            </h2>
            <p className="text-xs text-muted-foreground">
              Descubra se a parcela cabe na renda da família, com faixa e subsídio estimados.
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={copySummary}
          disabled={!simulationValid || result.verdict === "sem-dados"}
        >
          {copied ? <Check className="mr-2 h-4 w-4" /> : <ClipboardCopy className="mr-2 h-4 w-4" />}
          {copied ? "Resumo copiado!" : "Copiar resumo"}
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField
          label="Renda bruta familiar mensal"
          value={grossIncome}
          onChange={onGrossIncomeChange}
          currency
        />
        <NumberField
          label="Entrada disponível"
          value={downPayment}
          onChange={onDownPaymentChange}
          currency
        />
      </div>
      <p className="text-xs text-muted-foreground">
        O valor do imóvel usado aqui é o mesmo do campo “Valor do imóvel” acima — ele agora entra no
        cálculo: valor do imóvel − entrada − subsídio estimado = valor a financiar.
      </p>

      {!simulationValid ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm font-medium text-destructive"
        >
          A simulação está inválida no momento — corrija os dados acima para ver o veredito e os
          valores do MCMV.
        </p>
      ) : (
        <>
      <div
        className={`flex flex-wrap items-center gap-3 rounded-lg p-4 ${result.verdict === "cabe" ? "bg-emerald-600/10" : result.verdict === "sem-dados" ? "bg-muted" : "bg-amber-500/10"}`}
      >
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${verdictStyle.badge}`}>
          {MCMV_VERDICT_LABEL[result.verdict]}
        </span>
        <p className="flex-1 text-sm leading-relaxed text-foreground">{verdictStyle.text}</p>
      </div>

      <Card className="p-4">
        <Row
          label="Faixa MCMV (estimada)"
          value={result.band ? result.band.label : "Acima do programa"}
          hint={
            result.band
              ? `Renda de ${brl(result.band.minIncome)} a ${brl(result.band.maxIncome)} · teto do imóvel ${brl(result.band.propertyCeiling)}`
              : "Renda acima de R$ 13.000 — fora das faixas do MCMV"
          }
        />
        <Row
          label="Parcela máxima recomendada"
          value={brl(result.maxInstallment)}
          hint={`~30% da renda bruta · a 1ª parcela estimada é ${num(result.installmentRatio * 100, 1)}% da renda`}
        />
        <Row
          label="1ª parcela estimada"
          value={brl(firstInstallment)}
          hint={`Sistema ${system} · valor financiado estimado ${brl(result.financedAmount)}`}
        />
        <Row
          label="Subsídio estimado"
          value={brl(result.subsidy)}
          hint="Faixas 1 e 2: até R$ 55.000, caindo conforme a renda sobe · Faixas 3 e 4: sem subsídio direto"
        />
        <Row
          label="Valor a financiar (estimado)"
          value={brl(result.financedAmount)}
          hint="Valor do imóvel − entrada − subsídio estimado"
        />
        <Row
          label="Entrada + subsídio"
          value={brl(result.totalEntry)}
          hint="O que abate do valor do imóvel antes de financiar"
        />
        <Row
          label="Custos estimados de ITBI/registro"
          value={brl(result.itbiRegistryCosts)}
          hint={`Estimativa de ~${num(ITBI_REGISTRY_RATE * 100, 0)}% do valor do imóvel — varia por município e cartório`}
        />
        <Row
          label="Total para entrar no imóvel (estimado)"
          value={brl(result.cashNeeded)}
          hint="Entrada disponível + custos estimados de ITBI/registro"
        />
      </Card>
        </>
      )}

      <aside
        className="flex gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4"
        aria-label="Aviso sobre as estimativas do MCMV"
      >
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
        <div className="space-y-1 text-xs leading-relaxed text-muted-foreground">
          <p className="font-semibold text-foreground">{MCMV_DISCLAIMER}</p>
          <p>
            Faixas, tetos e subsídios usados aqui (regras urbanas de 2026): Faixa 1 até R$ 3.200 ·
            Faixa 2 de R$ 3.200,01 a R$ 5.000 · Faixa 3 de R$ 5.000,01 a R$ 9.600 · Faixa 4 de R$
            9.600,01 a R$ 13.000. Tetos do imóvel: R$ 275 mil (Faixas 1 e 2), R$ 400 mil (Faixa 3) e
            R$ 600 mil (Faixa 4), variando por localidade. O subsídio real depende da cidade, da
            composição familiar e da análise da Caixa.
          </p>
        </div>
      </aside>

      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Com o modo MCMV ativo, o “Valor financiado” da simulação passa a ser calculado
        automaticamente (imóvel − entrada − subsídio estimado). Desative o modo para voltar a
        informar o valor financiado manualmente.
      </p>
    </section>
  );
}
