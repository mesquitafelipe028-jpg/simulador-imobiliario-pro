import { ArrowUp, Calculator } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NumberField } from "@/components/simulator/field";
import { brl, monthlyRateFromAnnual } from "@/lib/amortization";
import { MCMV_DISCLAIMER, estimateSubsidy, getMcmvBand, mcmvRateNorthEast } from "@/lib/mcmv";

interface ReverseCalculatorProps {
  grossIncome: number;
  downPayment: number;
  onGrossIncomeChange: (v: number) => void;
  onDownPaymentChange: (v: number) => void;
  onApply: (propertyValue: number, financedAmount: number, annualRate: number) => void;
}

/**
 * Premissas conservadoras, próximas da calculadora rápida da Caixa:
 * - parcela de até 25% da renda (os encargos totais, com seguros e taxa de
 *   administração, ficam em torno de 30%);
 * - taxa MCMV do Nordeste por faixa de renda (não cotista);
 * - SAC em 360 meses;
 * - entrada mínima de 20% do imóvel (cota de 80%), que o subsídio e o FGTS
 *   podem compor;
 * - ITBI e despesas de ~5% do imóvel.
 * Resultado é ordem de grandeza, arredondado para baixo de R$ 5 mil em R$ 5 mil.
 */
const INSTALLMENT_RATIO = 0.25;
const TERM_MONTHS = 360;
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
  const band = getMcmvBand(grossIncome);
  const rate = mcmvRateNorthEast(grossIncome);
  const subsidy = estimateSubsidy(grossIncome);
  const maxInstallment = grossIncome * INSTALLMENT_RATIO;
  const monthlyRate = rate != null ? monthlyRateFromAnnual(rate) : 0;
  // 1ª parcela SAC = P/prazo + P*i  =>  P = parcela / (1/prazo + i)
  const maxFinanced =
    rate != null && maxInstallment > 0 ? maxInstallment / (1 / TERM_MONTHS + monthlyRate) : 0;
  const uncappedProperty = maxFinanced + downPayment + subsidy;
  const cappedByCeiling = band != null && uncappedProperty > band.propertyCeiling;
  const rawProperty = cappedByCeiling ? band.propertyCeiling : uncappedProperty;
  const maxProperty = floor5k(rawProperty);
  const financedAtMax = Math.max(0, floor5k(maxProperty - downPayment - subsidy));
  const installmentAtMax =
    financedAtMax > 0 ? financedAtMax / TERM_MONTHS + financedAtMax * monthlyRate : 0;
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
            Estimativa conservadora: parcela até 25% da renda, taxa MCMV do Nordeste da faixa, SAC
            em 360 meses e entrada mínima de 20%.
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
              1ª parcela em torno de {brl(Math.round(installmentAtMax))} · taxa de referência{" "}
              {rate?.toLocaleString("pt-BR")}% ao ano ({band ? band.label : "fora do MCMV"},
              Nordeste, não cotista)
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: "Financiamento aproximado",
                value: approx(financedAtMax),
                hint: "O que a renda comporta na parcela",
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
              {MCMV_DISCLAIMER} Seguros, idade, FGTS, avaliação do imóvel e análise de crédito
              mudam o valor aprovado.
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
