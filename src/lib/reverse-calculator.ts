/**
 * Calculadora reversa — "Descubra quanto você pode financiar".
 *
 * A partir de renda familiar bruta, entrada disponível, FGTS, entrada
 * parcelada com a construtora e valor do imóvel desejado, estima quanto dá
 * para financiar sem a prestação passar da parcela recomendada (~30% da
 * renda, premissa do simulador — não é o teto oficial da Caixa).
 *
 * Correções da auditoria de 13/12/2026:
 * - REMOVIDA a cota fixa de 80% do imóvel (sem fonte; gerava valores que
 *   não condizem com a realidade). A cota máxima virou regra configurável
 *   por modalidade/faixa/tipo de imóvel (financing-parameters.ts), hoje
 *   pendente de calibração: sem cota validada ou informada pelo usuário a
 *   partir de uma simulação oficial, o resultado é limitado só pela renda
 *   e a interface avisa que a cota da Caixa ainda pode reduzir o valor.
 * - Cotista FGTS não é presumido: sem resposta, taxa sem desconto + aviso.
 * - SAC ou PRICE à escolha; prazo à escolha, com idade do comprador mais
 *   velho e limite idade+prazo configurável (pendente de calibração).
 * - Seguros MIP/DFI, tarifa e TR como componentes separados quando
 *   informados; sem eles, a prestação é sinalizada como parcial e a
 *   capacidade de renda é calculada sobre amortização + juros.
 * - Entrada em dinheiro, FGTS e entrada parcelada com a construtora
 *   separados: falta em mãos ≠ falta total.
 * - Teto do imóvel validado antes de aplicar subsídio.
 *
 * São ESTIMATIVAS. A análise oficial da Caixa prevalece e nada aqui é
 * garantia de aprovação de crédito.
 */
import {
  firstInstallmentBreakdown,
  firstInstallmentFactor,
  monthlyRateFromAnnual,
  type InstallmentBreakdown,
  type System,
} from "./amortization.ts";
import {
  eligibleTermMonths,
  findLoanToValueRule,
  hasUnknownCharges,
  knownMonthlyCharges,
  resolveParameters,
  UNKNOWN_CHARGES,
  type FinancingParameters,
  type MonthlyCharges,
  type PropertyKind,
} from "./financing-parameters.ts";
import { estimateSubsidyDetail, getMcmvBand, mcmvRateNorthEast, type McmvBand } from "./mcmv.ts";

/** Prazo padrão da estimativa (mesmo padrão do simulador). */
export const REVERSE_DEFAULT_MONTHS = 360;
/**
 * Taxa padrão fora das faixas MCMV (mesma taxa inicial do simulador).
 * Premissa de exibição do simulador, não taxa oficial de nenhuma instituição.
 */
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
  /** Entrada parcelada com a construtora (opcional, separada do dinheiro em mãos). */
  builderInstallmentEntry?: number;
  propertyValue: number;
  propertyKind?: PropertyKind | null;
  /** Trabalha há 3 anos ou mais sob regime do FGTS? null = não informado. */
  fgtsContributor?: boolean | null;
  /** Idade do comprador mais velho (prazo elegível). */
  oldestBuyerAge?: number | null;
  system?: System;
  months?: number;
  /**
   * Cota máxima de financiamento (% do imóvel, 0-100) informada a partir de
   * uma simulação oficial. Sem ela e sem regra calibrada, nenhuma cota é
   * afirmada.
   */
  officialLoanToValuePct?: number | null;
  /** Seguros/tarifa/TR informados de uma simulação oficial, se houver. */
  charges?: MonthlyCharges;
  /** Subsídio oficial informado, se houver. */
  officialSubsidy?: number | null;
  parameters?: Partial<FinancingParameters>;
}

export interface ReverseResult {
  verdict: ReverseVerdict;
  band: McmvBand | null;
  /** Imóvel dentro do teto da faixa MCMV (false também fora do programa). */
  withinCeiling: boolean;
  annualRate: number;
  /** Taxa se for cotista FGTS (para exibir a diferença quando não informado). */
  annualRateIfContributor: number | null;
  system: System;
  months: number;
  /** Parcela máxima recomendada (~30% da renda). */
  maxInstallment: number;
  /** Maior financiamento cuja 1ª prestação cabe na parcela recomendada. */
  maxFinanciableByIncome: number;
  /**
   * Teto pela cota máxima sobre o imóvel. null = cota não calibrada nem
   * informada: nenhum teto pelo imóvel é afirmado.
   */
  maxFinanciableByProperty: number | null;
  /** Cota aplicada (fração) e sua origem; null quando nenhuma cota foi aplicada. */
  loanToValueApplied: number | null;
  loanToValueSource: "informada" | "regra-calibrada" | null;
  /** Menor dos tetos conhecidos (renda e, se houver, cota). */
  maxFinanciable: number;
  subsidy: number;
  subsidyKind: "estimado" | "informado" | "sem-subsidio";
  /** Entrada em dinheiro + FGTS (em mãos). */
  cashEntry: number;
  builderInstallmentEntry: number;
  /** Entrada em mãos + parcelada com a construtora. */
  availableEntry: number;
  /** Entrada necessária estimada (já abatido o subsídio). */
  requiredEntry: number;
  /** Quanto falta no total (0 quando entrada + parcelada bastam). */
  missingEntry: number;
  /** Quanto falta em mãos antes de contar a parcelada com a construtora. */
  missingCashEntry: number;
  /** Valor financiável no cenário informado (limitado aos tetos conhecidos). */
  financedAmount: number;
  /** Decomposição da 1ª prestação sobre financedAmount. */
  installment: InstallmentBreakdown;
  /** 1ª prestação estimada (total dos componentes conhecidos). */
  firstInstallment: number;
  /** 1ª prestação se financiasse tudo que falta (sem respeitar os tetos). */
  desiredInstallment: number;
  /** desiredInstallment como fração da renda. */
  desiredInstallmentRatio: number;
  /** Pendências/premissas que a interface deve exibir junto do resultado. */
  warnings: string[];
}

/** 1ª parcela SAC de um principal: amortização constante + juros do 1º mês. */
export function sacFirstInstallment(principal: number, annualRate: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  return principal / months + principal * monthlyRateFromAnnual(annualRate);
}

export function computeReverse(input: ReverseInput): ReverseResult {
  const params = resolveParameters(input.parameters);
  const grossIncome = Math.max(0, input.grossIncome || 0);
  const propertyValue = Math.max(0, input.propertyValue || 0);
  const cashEntry = Math.max(0, input.downPayment || 0) + Math.max(0, input.fgtsAvailable ?? 0);
  const builderInstallmentEntry = Math.max(0, input.builderInstallmentEntry ?? 0);
  const availableEntry = cashEntry + builderInstallmentEntry;
  const fgtsContributor = input.fgtsContributor ?? null;
  const system: System = input.system ?? "SAC";
  const charges = input.charges ?? UNKNOWN_CHARGES;
  const warnings: string[] = [];

  const band = getMcmvBand(grossIncome);
  const ceiling = params.municipalityPropertyCeiling ?? band?.propertyCeiling ?? null;
  const withinCeiling =
    band != null && propertyValue > 0 && ceiling != null && propertyValue <= ceiling;

  // Taxa: cotista não presumido. Fora do MCMV, taxa padrão do simulador.
  const rateInProgram = mcmvRateNorthEast(grossIncome, fgtsContributor);
  const annualRate = rateInProgram ?? REVERSE_DEFAULT_ANNUAL_RATE;
  const annualRateIfContributor =
    fgtsContributor == null ? mcmvRateNorthEast(grossIncome, true) : null;
  if (fgtsContributor == null && band != null && band.faixa <= 3) {
    warnings.push(
      "Não informado se trabalha há 3 anos ou mais sob regime do FGTS: taxa calculada sem o desconto de cotista.",
    );
  }
  if (band == null && grossIncome > 0) {
    warnings.push(
      "Renda acima das faixas do MCMV: taxa usada é a premissa padrão do simulador, não uma taxa oficial.",
    );
  }

  const term = eligibleTermMonths({
    desiredMonths: input.months ?? REVERSE_DEFAULT_MONTHS,
    oldestBuyerAge: input.oldestBuyerAge ?? null,
    parameters: params,
  });
  const months = term.months;
  if (term.cappedByAge) {
    warnings.push(`Prazo limitado a ${months} meses pelo limite de idade + prazo.`);
  } else if (term.ageNotValidated && (input.oldestBuyerAge ?? 0) > 0) {
    warnings.push(
      "Idade informada, mas o limite de idade + prazo ainda não foi calibrado: prazo máximo elegível não validado.",
    );
  }

  // Teto do imóvel validado antes do subsídio.
  const subsidyEstimate = estimateSubsidyDetail({
    grossIncome,
    propertyValue,
    band,
    officialSubsidy: input.officialSubsidy ?? null,
    parameters: params,
  });
  const subsidy = subsidyEstimate.amount;
  warnings.push(...subsidyEstimate.notes);

  // Capacidade pela renda: prestação completa conhecida dentro da parcela
  // recomendada. Seguros/tarifa informados consomem parte da parcela.
  const maxInstallment = grossIncome * params.recommendedInstallmentRatio;
  const fixedCharges = knownMonthlyCharges(charges);
  const factor = firstInstallmentFactor(annualRate, months, system);
  const maxFinanciableByIncome =
    factor > 0 ? Math.max(0, maxInstallment - fixedCharges) / factor : 0;
  if (hasUnknownCharges(charges)) {
    warnings.push(
      "Prestação parcial: seguros MIP/DFI, tarifa e TR ainda não informados/calibrados — a prestação real da Caixa será maior e o financiável pela renda, menor.",
    );
  }

  // Cota máxima: só aplica regra calibrada ou cota oficial informada.
  // Sem nenhuma das duas, nenhum teto pelo imóvel é afirmado.
  const rule = findLoanToValueRule(
    band != null ? "mcmv" : "fora-do-mcmv",
    band?.faixa ?? null,
    input.propertyKind ?? null,
    params.loanToValueRules,
  );
  let loanToValueApplied: number | null = null;
  let loanToValueSource: ReverseResult["loanToValueSource"] = null;
  if (input.officialLoanToValuePct != null && input.officialLoanToValuePct > 0) {
    loanToValueApplied = Math.min(1, input.officialLoanToValuePct / 100);
    loanToValueSource = "informada";
  } else if (rule?.maxLoanToValue != null) {
    loanToValueApplied = rule.maxLoanToValue;
    loanToValueSource = "regra-calibrada";
  }
  const maxFinanciableByProperty =
    loanToValueApplied != null ? propertyValue * loanToValueApplied : null;
  if (loanToValueApplied == null && grossIncome > 0 && propertyValue > 0) {
    warnings.push(
      "Cota máxima de financiamento da Caixa ainda não calibrada para esse caso: o valor financiável está limitado só pela renda e pode ser reduzido pela cota oficial. Informe a cota de uma simulação oficial para aplicar o teto.",
    );
  }
  const maxFinanciable =
    maxFinanciableByProperty != null
      ? Math.min(maxFinanciableByIncome, maxFinanciableByProperty)
      : maxFinanciableByIncome;

  const requiredEntry = Math.max(0, propertyValue - maxFinanciable - subsidy);
  const missingEntry = Math.max(0, requiredEntry - availableEntry);
  const missingCashEntry = Math.max(0, requiredEntry - cashEntry);

  const desiredFinanced = Math.max(0, propertyValue - availableEntry - subsidy);
  const financedAmount = Math.min(desiredFinanced, maxFinanciable);
  const installment = firstInstallmentBreakdown({
    principal: financedAmount,
    annualRate,
    months,
    system,
    charges,
  });
  const desiredInstallment = firstInstallmentBreakdown({
    principal: desiredFinanced,
    annualRate,
    months,
    system,
    charges,
  }).total;
  const desiredInstallmentRatio = grossIncome > 0 ? desiredInstallment / grossIncome : 0;

  let verdict: ReverseVerdict = "sem-dados";
  if (grossIncome > 0 && propertyValue > 0) {
    if (missingEntry <= 0) verdict = "renda-da";
    else if (desiredInstallmentRatio <= params.tightInstallmentRatio) verdict = "apertado";
    else verdict = "renda-nao-da";
  }

  return {
    verdict,
    band,
    withinCeiling,
    annualRate,
    annualRateIfContributor,
    system,
    months,
    maxInstallment,
    maxFinanciableByIncome,
    maxFinanciableByProperty,
    loanToValueApplied,
    loanToValueSource,
    maxFinanciable,
    subsidy,
    subsidyKind: subsidyEstimate.kind,
    cashEntry,
    builderInstallmentEntry,
    availableEntry,
    requiredEntry,
    missingEntry,
    missingCashEntry,
    financedAmount,
    installment,
    firstInstallment: installment.total,
    desiredInstallment,
    desiredInstallmentRatio,
    warnings,
  };
}
