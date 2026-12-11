import { AlertTriangle, Calculator, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { NumberField } from "@/components/simulator/field";
import { brl, num } from "@/lib/amortization";
import { MCMV_DISCLAIMER } from "@/lib/mcmv";
import {
  REVERSE_VERDICT_LABEL,
  computeReverse,
  type ReverseVerdict,
} from "@/lib/reverse-calculator";

/** WhatsApp comercial do Felipe. */
const WHATSAPP_NUMBER = "5585981403048";

const VERDICT_STYLE: Record<ReverseVerdict, { badge: string; box: string }> = {
  "renda-da": { badge: "bg-emerald-600 text-white", box: "bg-emerald-600/10" },
  apertado: { badge: "bg-amber-500 text-white", box: "bg-amber-500/10" },
  "renda-nao-da": { badge: "bg-red-600 text-white", box: "bg-red-600/10" },
  "sem-dados": { badge: "bg-muted text-muted-foreground", box: "bg-muted" },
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

interface ReverseCalculatorPanelProps {
  grossIncome: number;
  downPayment: number;
  fgtsAvailable: number;
  propertyValue: number;
  onGrossIncomeChange: (v: number) => void;
  onDownPaymentChange: (v: number) => void;
  onFgtsAvailableChange: (v: number) => void;
  onPropertyValueChange: (v: number) => void;
}

export function ReverseCalculatorPanel({
  grossIncome,
  downPayment,
  fgtsAvailable,
  propertyValue,
  onGrossIncomeChange,
  onDownPaymentChange,
  onFgtsAvailableChange,
  onPropertyValueChange,
}: ReverseCalculatorPanelProps) {
  const result = computeReverse({ grossIncome, downPayment, fgtsAvailable, propertyValue });
  const style = VERDICT_STYLE[result.verdict];

  const verdictText =
    result.verdict === "sem-dados"
      ? "Preencha sua renda, a entrada que você tem e o valor do imóvel que você quer."
      : result.verdict === "renda-da"
        ? result.financedAmount > 0
          ? `Com a entrada que você tem, a parcela estimada fica dentro dos ~30% da sua renda. Vale avançar para a simulação oficial.`
          : "Sua entrada cobre o valor do imóvel — nem precisaria financiar esse valor."
        : result.verdict === "apertado"
          ? `Sua renda aguenta a parcela, mas falta ${brl(result.missingEntry)} de entrada para fechar esse imóvel. Dá para parcelar a entrada com a construtora em muitos casos — me chama que eu vejo as opções.`
          : `Para esse imóvel, faltam ${brl(result.missingEntry)} de entrada e a parcela passaria de 35% da sua renda. Vale olhar um imóvel de menor valor, compor renda com alguém da família ou juntar mais entrada.`;

  const openWhatsApp = () => {
    const params = new URLSearchParams({
      calculadora: "1",
      renda: String(Math.round(grossIncome)),
      entrada: String(Math.round(downPayment)),
      fgts: String(Math.round(fgtsAvailable)),
      imovel: String(Math.round(propertyValue)),
    });
    const link = `${window.location.origin}${window.location.pathname}?${params.toString()}`;
    const lines = [
      "Olá, Felipe! Fiz a calculadora “quanto posso financiar” no seu simulador:",
      "",
      `Renda familiar bruta: ${brl(grossIncome)}`,
      `Entrada que tenho: ${brl(downPayment)}${fgtsAvailable > 0 ? ` + FGTS ${brl(fgtsAvailable)}` : ""}`,
      `Imóvel que quero: ${brl(propertyValue)}`,
      ...(result.subsidy > 0 ? [`Subsídio estimado: ${brl(result.subsidy)}`] : []),
      `Valor financiável estimado: ${brl(result.financedAmount)}`,
      `Parcela mensal estimada: ${brl(result.firstInstallment)} (SAC, ${result.months} meses)`,
      ...(result.missingEntry > 0
        ? [`Falta de entrada estimada: ${brl(result.missingEntry)}`]
        : []),
      `Resultado: ${REVERSE_VERDICT_LABEL[result.verdict]}`,
      "",
      "Quero ajuda para aprovar meu financiamento. Pode me orientar?",
      link,
    ];
    window.open(
      `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`,
      "_blank",
    );
  };

  return (
    <section
      className="card-elevated space-y-5 border-2 border-gold/50 p-5"
      aria-label="Descubra quanto você pode financiar"
    >
      <div className="flex items-center gap-2">
        <span className="rounded-md bg-gold/20 p-2">
          <Calculator className="h-4 w-4 text-gold" />
        </span>
        <div>
          <h2 className="font-display text-base font-semibold text-foreground">
            Descubra quanto você pode financiar
          </h2>
          <p className="text-xs text-muted-foreground">
            Primeiro imóvel em Fortaleza e região metropolitana: informe sua renda, a entrada que
            você tem e o valor do imóvel — a resposta sai na hora, sem cadastro.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <NumberField
          label="Renda familiar bruta"
          value={grossIncome}
          onChange={onGrossIncomeChange}
          currency
        />
        <NumberField
          label="Entrada que você tem"
          value={downPayment}
          onChange={onDownPaymentChange}
          currency
          emptyWhenZero
        />
        <NumberField
          label="FGTS disponível (opcional)"
          value={fgtsAvailable}
          onChange={onFgtsAvailableChange}
          currency
          emptyWhenZero
        />
        <NumberField
          label="Valor do imóvel desejado"
          value={propertyValue}
          onChange={onPropertyValueChange}
          currency
        />
      </div>

      <div className={`flex flex-wrap items-center gap-3 rounded-lg p-4 ${style.box}`}>
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${style.badge}`}>
          {REVERSE_VERDICT_LABEL[result.verdict]}
        </span>
        <p className="min-w-52 flex-1 text-sm leading-relaxed text-foreground">{verdictText}</p>
      </div>

      {result.verdict !== "sem-dados" ? (
        <Card className="p-4">
          <Row
            label="Valor financiável estimado"
            value={brl(result.financedAmount)}
            hint={`Parcela de até ~30% da renda (${brl(result.maxInstallment)}) e financiamento de até 80% do imóvel`}
          />
          <Row
            label="Parcela mensal estimada (1ª parcela)"
            value={brl(result.firstInstallment)}
            hint={`Sistema SAC em ${result.months} meses · taxa estimada de ${num(result.annualRate, 2)}% ao ano${result.band ? ` · ${result.band.label} do MCMV` : " · fora das faixas do MCMV"}`}
          />
          <Row
            label="Entrada necessária estimada"
            value={brl(result.requiredEntry)}
            hint={
              result.subsidy > 0
                ? `Já abatido o subsídio estimado de ${brl(result.subsidy)}`
                : "Sem subsídio estimado para essa renda/imóvel"
            }
          />
          {result.missingEntry > 0 ? (
            <Row
              label="Quanto falta de entrada"
              value={brl(result.missingEntry)}
              hint={`Você informou ${brl(result.availableEntry)} de entrada${fgtsAvailable > 0 ? " (com FGTS)" : ""}`}
            />
          ) : null}
          {result.subsidy > 0 ? (
            <Row
              label="Subsídio estimado (MCMV)"
              value={brl(result.subsidy)}
              hint="Só até R$ 4.000 de renda, caindo forte conforme a renda sobe"
            />
          ) : null}
          {result.band && !result.withinCeiling ? (
            <Row
              label="Teto do MCMV para sua faixa"
              value={brl(result.band.propertyCeiling)}
              hint="Esse imóvel está acima do teto do programa para a sua renda — sem subsídio nesse valor"
            />
          ) : null}
        </Card>
      ) : null}

      <Button
        className="min-h-11 w-full bg-[#25d366] font-semibold text-[#06351b] hover:bg-[#1fb857] sm:w-auto"
        onClick={openWhatsApp}
        disabled={result.verdict === "sem-dados"}
      >
        <MessageCircle className="mr-2 h-4 w-4" /> Quero ajuda para aprovar meu financiamento
      </Button>

      <aside
        className="flex gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4"
        aria-label="Aviso sobre as estimativas da calculadora"
      >
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
        <p className="text-xs leading-relaxed text-muted-foreground">
          <span className="font-semibold text-foreground">{MCMV_DISCLAIMER}</span> A estimativa
          considera parcela de até ~30% da renda bruta, financiamento de até 80% do imóvel, sistema
          SAC em {result.months} meses e não inclui seguros, tarifas nem correção pela TR. Custos
          de ITBI e registro são à parte.
        </p>
      </aside>
    </section>
  );
}
