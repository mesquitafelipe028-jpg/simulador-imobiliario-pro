import { useState } from "react";
import { ArrowUp, Calculator } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { NumberField } from "@/components/simulator/field";
import { brl } from "@/lib/amortization";
import { MCMV_DISCLAIMER, estimateSubsidy, getMcmvBand, mcmvRateNorthEast } from "@/lib/mcmv";

interface ReverseCalculatorProps {
  grossIncome: number;
  downPayment: number;
  onGrossIncomeChange: (v: number) => void;
  onDownPaymentChange: (v: number) => void;
  onApply: (propertyValue: number, financedAmount: number, annualRate: number) => void;
}

/**
 * Premissas calibradas numa simulação real da Caixa (Fortaleza, imóvel novo):
 * renda de R$ 3.027, cotista, imóvel de R$ 240 mil, financiamento de
 * R$ 176.570, subsídio de R$ 7.972, PRICE em 420 meses, taxa nominal de
 * 4,50% ao ano e encargo de R$ 908 (30% da renda), já com seguros e taxa
 * de administração. Daí:
 * - encargo total de até 30% da renda, incluindo seguros (~0,027% do
 *   financiamento ao mês) e taxa de administração de R$ 25;
 * - PRICE em 420 meses, taxa nominal da faixa no Nordeste (cotista ou não);
 * - entrada mínima de 20% do imóvel (cota de 80%), que subsídio e FGTS
 *   podem compor;
 * - ITBI e despesas de ~5% do imóvel.
 * Resultado aproximado, arredondado para baixo de R$ 5 mil em R$ 5 mil.
 */
const CHARGE_RATIO = 0.3;
const TERM_MONTHS = 420;
const INSURANCE_MONTHLY_RATIO = 0.000268;
const ADMIN_FEE = 25;
const MIN_ENTRY_RATIO = 0.2;
const COSTS_RATIO = 0.05;

const approx = (v: number) => `≈ R$ ${Math.round(v / 1000).toLocaleString("pt-BR")} mil`;
const floor5k = (v: number) => Math.floor(v / 5000) * 5000;

export function ReverseCalculator({
  grossIncome,
  downPayment,
  onGrossIncomeChange,
  onDownPaymentChange,
  onApply,
}: ReverseCalculatorProps) {
  const [fgtsContributor, setFgtsContributor] = useState(true);
  const band = getMcmvBand(grossIncome);
  const rate = mcmvRateNorthEast(grossIncome, fgtsContributor);
  const subsidy = estimateSubsidy(grossIncome);
  const maxCharge = grossIncome * CHARGE_RATIO;
  // Taxa nominal: juros mensais = taxa anual / 12, como na simulação da Caixa.
  const monthlyRate = rate != null ? rate / 100 / 12 : 0;
  const priceFactor =
    monthlyRate > 0 ? monthlyRate / (1 - Math.pow(1 + monthlyRate, -TERM_MONTHS)) : 0;
  const maxFinanced =
    rate != null && maxCharge > ADMIN_FEE
      ? (maxCharge - ADMIN_FEE) / (priceFactor + INSURANCE_MONTHLY_RATIO)
      : 0;
  const uncappedProperty = maxFinanced + downPayment + subsidy;
  const cappedByCeiling = band != null && uncappedProperty > band.propertyCeiling;
  const rawProperty = cappedByCeiling ? band.propertyCeiling : uncappedProperty;
  const maxProperty = floor5k(rawProperty);
  const financedAtMax = Math.max(0, floor5k(maxProperty - downPayment - subsidy));
  const chargeAtMax =
    financedAtMax > 0
      ? financedAtMax * (priceFactor + INSURANCE_MONTHLY_RATIO) + ADMIN_FEE
      : 0;
  const minEntry = maxProperty * MIN_ENTRY_RATIO;
  const entryGap = Math.max(0, minEntry - downPayment - subsidy);
  const costs = maxProperty * COSTS_RATIO;
  const valid = grossIncome > 0 && rate != null && financedAtMax > 0;

  return (
    <section className="card-elevated space-y-5 p-5" aria-label="Calculadora reversa por renda">
      <div className="flex items-center gap-2">
        <span className="rounded-md bg-gold/20 p-2">
          <Calculator className="h-4 w-4 text-gold" />
        </span>
        <div>
          <h2 className="font-display text-base font-semibold text-foreground">
            Quanto imóvel cabe na renda? (aproximado)
          </h2>
          <p className="text-xs text-muted-foreground">
            Como na Caixa: PRICE em 420 meses, encargo total até 30% da renda já com seguros e
            taxa, taxa MCMV do Nordeste da faixa e entrada mínima de 20%.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField
          label="Renda bruta familiar mensal"
          value={grossIncome}
          onChange={onGrossIncomeChange}
          currency
        />
        <NumberField
          label="Entrada disponível (sem subsídio)"
          value={downPayment}
          onChange={onDownPaymentChange}
          currency
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-foreground">Cotista do FGTS (3 anos ou mais)</p>
          <p className="text-xs text-muted-foreground">
            Cotista paga taxa menor até a Faixa 3.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Label htmlFor="reverse-fgts" className="text-xs font-medium text-muted-foreground">
            {fgtsContributor ? "Sim" : "Não"}
          </Label>
          <Switch
            id="reverse-fgts"
            checked={fgtsContributor}
            onCheckedChange={setFgtsContributor}
          />
        </div>
      </div>

      {valid ? (
        <>
          <div className="rounded-lg bg-primary p-5 text-primary-foreground">
            <p className="text-xs font-semibold uppercase tracking-wider opacity-85">
              Imóvel de até, aproximadamente
            </p>
            <p className="mt-1 font-display text-3xl font-bold tabular-nums">
              {approx(maxProperty)}
            </p>
            <p className="mt-1 text-sm opacity-90">
              Encargo mensal em torno de {brl(Math.round(chargeAtMax))} já com seguros e taxa ·
              taxa de referência {rate?.toLocaleString("pt-BR")}% ao ano (
              {band ? band.label : "fora do MCMV"}, Nordeste
              {fgtsContributor ? ", cotista" : ", não cotista"})
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: "Financiamento aproximado",
                value: approx(financedAtMax),
                hint: "O que a renda comporta no encargo",
              },
              {
                label: "Subsídio aproximado",
                value: subsidy > 0 ? approx(subsidy) : "R$ 0",
                hint:
                  grossIncome > 4000
                    ? "Sem subsídio acima de R$ 4.000 de renda"
                    : "Cai conforme a renda sobe; depende da cidade e do imóvel",
              },
              {
                label: "Entrada mínima (20%)",
                value: approx(minEntry),
                hint:
                  entryGap > 0
                    ? `Faltam ≈ ${brl(Math.round(entryGap))} além da entrada e do subsídio`
                    : "Entrada + subsídio cobrem o mínimo",
              },
              {
                label: "ITBI e despesas",
                value: approx(costs),
                hint: "~5% do imóvel, como na calculadora da Caixa",
              },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-border bg-background p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {item.label}
                </p>
                <p className="mt-1 font-display text-lg font-semibold tabular-nums text-foreground">
                  {item.value}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">{item.hint}</p>
              </div>
            ))}
          </div>

          {cappedByCeiling ? (
            <p className="rounded-lg border border-gold/50 bg-gold-soft p-3 text-sm text-foreground">
              A renda comportaria um imóvel maior, mas o teto da {band.label} é{" "}
              {approx(band.propertyCeiling)} — acima disso sai do MCMV.
            </p>
          ) : null}
          {band == null ? (
            <p className="rounded-lg border border-border bg-muted p-3 text-sm text-foreground">
              Renda acima das faixas do MCMV: estimativa sem subsídio e sem teto do programa.
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button
              className="min-h-11"
              onClick={() => rate != null && onApply(maxProperty, financedAtMax, rate)}
            >
              <ArrowUp className="mr-2 h-4 w-4" /> Usar esses valores na simulação
            </Button>
            <p className="text-xs text-muted-foreground">
              {MCMV_DISCLAIMER} Idade, FGTS, avaliação do imóvel e análise de crédito mudam o
              valor aprovado.
            </p>
          </div>
        </>
      ) : (
        <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
          Informe a renda bruta familiar para ver, aproximadamente, o valor do imóvel, o
          financiamento, o subsídio e a entrada mínima.
        </p>
      )}
    </section>
  );
}
