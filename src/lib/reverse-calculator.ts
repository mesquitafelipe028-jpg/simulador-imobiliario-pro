/**
 * Calculadora reversa — "Descubra quanto você pode financiar".
 *
 * A partir de renda familiar bruta, entrada disponível (+ FGTS opcional) e
 * valor do imóvel desejado, estima quanto dá para financiar sem a parcela
 * passar de ~30% da renda.
 *
 * Premissas (todas exibidas na tela, nada escondido):
 * - Parcela máxima: ~30% da renda bruta familiar (MAX_INSTALLMENT_RATIO).
 * - Financiamento de até 80% do valor do imóvel (cota usual Caixa/MCMV);
 *   o restante precisa vir de entrada + subsídio.
 * - Sistema SAC (1ª parcela é a maior — estimativa conservadora), prazo
 *   padrão de 360 meses, o mesmo padrão do simulador.
 * - Taxa: tabela MCMV Nordeste por renda (mcmvRateNorthEast) quando a renda
 *   está nas faixas do programa; fora dele, a taxa padrão do simulador.
 * - Subsídio: curva já corrigida de estimateSubsidy (só até R$ 4.000 de
 *   renda) e apenas se o imóvel estiver dentro do teto da faixa.
 *
 * São ESTIMATIVAS. A análise oficial da Caixa prevalece e nada aqui é
 * garantia de aprovação de crédito.
 */
import { monthlyRateFromAnnual } from "./amortization.ts";
import {
  MAX_INSTALLMENT_RATIO,
  TIGHT_INSTALLMENT_RATIO,
  estimateSubsidy,
  getMcmvBand,
  mcmvRateNorthEast,
  type McmvBand,
} from "./mcmv.ts";

/** Cota máxima de financiamento sobre o valor do imóvel. */
export const MAX_LOAN_TO_VALUE = 0.8;
/** Prazo padrão da estimativa (mesmo padrão do simulador). */
export const REVERSE_DEFAULT_MONTHS = 360;
/** Taxa padrão fora das faixas MCMV (mesma taxa inicial do simulador). */
export const REVERSE_DEFAULT_ANNUAL_RATE = 9.5;

export type ReverseVerdict = "renda-da" | "apertado" | "renda-nao-da" | "sem-dados";

export const REVERSE_VERDICT_LABEL: Record<ReverseVerdict, string> = {
  "renda-da": "Sua renda dá",
  apertado: "Fica apertado",
  "renda-nao-da": "Sua renda não dá para esse imóvel",
  "sem-dados": "Preencha os dados",
};

export interface ReverseInput {
  grossIncome: number;
  /** Entrada em dinheiro que a pessoa já tem. */
  downPayment: number;
  /** FGTS disponível para somar na entrada (opcional). */
  fgtsAvailable?: number;
  propertyValue: number;
  months?: number;
}

export interface ReverseResult {
  verdict: ReverseVerdict;
  band: McmvBand | null;
  /** Imóvel dentro do teto da faixa MCMV (false também fora do programa). */
  withinCeiling: boolean;
  annualRate: number;
  months: number;
  /** Parcela máxima recomendada (~30% da renda). */
  maxInstallment: number;
  /** Maior financiamento cuja 1ª parcela SAC cabe em ~30% da renda. */
  maxFinanciableByIncome: number;
  /** Teto de 80% do valor do imóvel. */
  maxFinanciableByProperty: number;
  /** Menor dos dois tetos acima. */
  maxFinanciable: number;
  subsidy: number;
  /** Entrada + FGTS informados. */
  availableEntry: number;
  /** Entrada necessária estimada (já abatido o subsídio). */
  requiredEntry: number;
  /** Quanto falta de entrada (0 quando a entrada informada basta). */
  missingEntry: number;
  /** Valor financiável no cenário informado (limitado ao teto). */
  financedAmount: number;
  /** 1ª parcela SAC estimada sobre financedAmount. */
  firstInstallment: number;
  /** 1ª parcela se financiasse tudo que falta (sem respeitar os tetos). */
  desiredInstallment: number;
  /** desiredInstallment como fração da renda. */
  desiredInstallmentRatio: number;
}

/** 1ª parcela SAC de um principal: amortização constante + juros do 1º mês. */
export function sacFirstInstallment(principal: number, annualRate: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  return principal / months + principal * monthlyRateFromAnnual(annualRate);
}

export function computeReverse(input: ReverseInput): ReverseResult {
  const grossIncome = Math.max(0, input.grossIncome || 0);
  const propertyValue = Math.max(0, input.propertyValue || 0);
  const availableEntry =
    Math.max(0, input.downPayment || 0) + Math.max(0, input.fgtsAvailable ?? 0);
  const months =
    input.months != null && Number.isFinite(input.months) && input.months > 0
      ? Math.round(input.months)
      : REVERSE_DEFAULT_MONTHS;

  const band = getMcmvBand(grossIncome);
  const withinCeiling = band != null && propertyValue > 0 && propertyValue <= band.propertyCeiling;
  const annualRate = mcmvRateNorthEast(grossIncome) ?? REVERSE_DEFAULT_ANNUAL_RATE;
  // Subsídio só dentro do programa e do teto do imóvel.
  const subsidy = withinCeiling ? estimateSubsidy(grossIncome) : 0;

  const maxInstallment = grossIncome * MAX_INSTALLMENT_RATIO;
  const installmentFactor = 1 / months + monthlyRateFromAnnual(annualRate);
  const maxFinanciableByIncome = installmentFactor > 0 ? maxInstallment / installmentFactor : 0;
  const maxFinanciableByProperty = propertyValue * MAX_LOAN_TO_VALUE;
  const maxFinanciable = Math.min(maxFinanciableByIncome, maxFinanciableByProperty);

  const requiredEntry = Math.max(0, propertyValue - maxFinanciable - subsidy);
  const missingEntry = Math.max(0, requiredEntry - availableEntry);

  const desiredFinanced = Math.max(0, propertyValue - availableEntry - subsidy);
  const financedAmount = Math.min(desiredFinanced, maxFinanciable);
  const firstInstallment = sacFirstInstallment(financedAmount, annualRate, months);
  const desiredInstallment = sacFirstInstallment(desiredFinanced, annualRate, months);
  const desiredInstallmentRatio = grossIncome > 0 ? desiredInstallment / grossIncome : 0;

  let verdict: ReverseVerdict = "sem-dados";
  if (grossIncome > 0 && propertyValue > 0) {
    if (missingEntry <= 0) verdict = "renda-da";
    else if (desiredInstallmentRatio <= TIGHT_INSTALLMENT_RATIO) verdict = "apertado";
    else verdict = "renda-nao-da";
  }

  return {
    verdict,
    band,
    withinCeiling,
    annualRate,
    months,
    maxInstallment,
    maxFinanciableByIncome,
    maxFinanciableByProperty,
    maxFinanciable,
    subsidy,
    availableEntry,
    requiredEntry,
    missingEntry,
    financedAmount,
    firstInstallment,
    desiredInstallment,
    desiredInstallmentRatio,
  };
}
