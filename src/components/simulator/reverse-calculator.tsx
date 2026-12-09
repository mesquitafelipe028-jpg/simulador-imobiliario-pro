import { ArrowUp, Calculator } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NumberField } from "@/components/simulator/field";
import { brl, monthlyRateFromAnnual, type System } from "@/lib/amortization";
import {
  ITBI_REGISTRY_RATE,
  MAX_INSTALLMENT_RATIO,
  MCMV_DISCLAIMER,
  estimateSubsidy,
  getMcmvBand,
} from "@/lib/mcmv";

interface ReverseCalculatorProps {
  grossIncome: number;
  downPayment: number;
  onGrossIncomeChange: (v: number) => void;
  onDownPaymentChange: (v: number) => void;
  annualRate: number;
  months: number;
  system: System;
  onApply: (propertyValue: number, financedAmount: number) => void;
}

/** Maior valor financiado cuja 1ª parcela não passa da parcela máxima. */
export function maxFinancedFromInstallment(
  maxInstallment: number,
  annualRate: number,
  months: number,
  system: System,
): number {
  if (maxInstallment <= 0 || months <= 0) return 0;
  const i = monthlyRateFromAnnual(Math.max(0, annualRate));
  if (system === "SAC") {
    // 1ª parcela SAC = P/prazo + P*i
    return maxInstallment / (1 / months + i);
  }
  // PRICE: parcela fixa = P*i / (1 - (1+i)^-prazo)
  if (i === 0) return maxInstallment * months;
  return (maxInstallment * (1 - Math.pow(1 + i, -months))) / i;
}

function firstInstallmentOf(
  principal: number,
  annualRate: number,
  months: number,
  system: System,
): number {
  if (principal <= 0 || months <= 0) return 0;
  const i = monthlyRateFromAnnual(Math.max(0, annualRate));
  if (system === "SAC") return principal / months + principal * i;
  if (i === 0) return principal / months;
  return (principal * i) / (1 - Math.pow(1 + i, -months));
}

export function ReverseCalculator({
  grossIncome,
  downPayment,
  onGrossIncomeChange,
  onDownPaymentChange,
  annualRate,
  months,
  system,
  onApply,
}: ReverseCalculatorProps) {
  const band = getMcmvBand(grossIncome);
  const subsidy = estimateSubsidy(grossIncome);
  const maxInstallment = Math.max(0, grossIncome * MAX_INSTALLMENT_RATIO);
  const maxFinanced = maxFinancedFromInstallment(maxInstallment, annualRate, months, system);
  const uncappedProperty = maxFinanced + downPayment + subsidy;
  const cappedByCeiling = band != null && uncappedProperty > band.propertyCeiling;
  const maxProperty = cappedByCeiling ? band.propertyCeiling : uncappedProperty;
  const financedAtMax = Math.max(0, maxProperty - downPayment - subsidy);
  const installmentAtMax = firstInstallmentOf(financedAtMax, annualRate, months, system);
  const itbiCosts = maxProperty * ITBI_REGISTRY_RATE;
  const valid = grossIncome > 0 && months > 0 && annualRate > 0 && financedAtMax > 0;

  return (
    <section className="card-elevated space-y-5 p-5" aria-label="Calculadora reversa por renda">
      <div className="flex items-center gap-2">
        <span className="rounded-md bg-gold/20 p-2">
          <Calculator className="h-4 w-4 text-gold" />
        </span>
        <div>
          <h2 className="font-display text-base font-semibold text-foreground">
            Quanto imóvel cabe na renda?
          </h2>
          <p className="text-xs text-muted-foreground">
            A partir da renda e da entrada, usando a taxa, o prazo e o sistema dos parâmetros
            acima ({system}).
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
          label="Entrada disponível"
          value={downPayment}
          onChange={onDownPaymentChange}
          currency
        />
      </div>

      {valid ? (
        <>
          <div className="rounded-lg bg-primary p-5 text-primary-foreground">
            <p className="text-xs font-semibold uppercase tracking-wider opacity-85">
              Imóvel de até
            </p>
            <p className="mt-1 font-display text-3xl font-bold tabular-nums">{brl(maxProperty)}</p>
            <p className="mt-1 text-sm opacity-90">
              1ª parcela estimada de {brl(installmentAtMax)} · limite de {brl(maxInstallment)}{" "}
              (~30% da renda)
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: "Valor a financiar",
                value: brl(financedAtMax),
                hint: "Imóvel − entrada − subsídio",
              },
              {
                label: "Subsídio estimado",
                value: brl(subsidy),
                hint: band ? band.label : "Fora das faixas do MCMV",
              },
              {
                label: "ITBI/registro estimados",
                value: brl(itbiCosts),
                hint: "~4% do imóvel, varia por cidade",
              },
              {
                label: "Total para entrar",
                value: brl(downPayment + itbiCosts),
                hint: "Entrada + custos estimados",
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
              {brl(band.propertyCeiling)} — acima disso sai do MCMV.
            </p>
          ) : null}
          {band == null ? (
            <p className="rounded-lg border border-border bg-muted p-3 text-sm text-foreground">
              Renda acima das faixas do MCMV: cálculo sem subsídio e sem teto do programa.
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <Button
              className="min-h-11"
              onClick={() => onApply(Math.round(maxProperty), Math.round(financedAtMax))}
            >
              <ArrowUp className="mr-2 h-4 w-4" /> Usar esses valores na simulação
            </Button>
            <p className="text-xs text-muted-foreground">{MCMV_DISCLAIMER}</p>
          </div>
        </>
      ) : (
        <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
          Informe a renda bruta familiar para ver o valor máximo do imóvel, a parcela limite e o
          total para entrar.
        </p>
      )}
    </section>
  );
}
