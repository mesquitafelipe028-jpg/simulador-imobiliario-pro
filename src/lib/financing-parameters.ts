/**
 * Parâmetros configuráveis do financiamento (Caixa / MCMV).
 *
 * REGRA FUNDAMENTAL (auditoria de 13/12/2026): nenhum parâmetro aqui pode ser
 * inventado. Cada parâmetro carrega sua fonte e seu status:
 * - "documentado": valor que já constava no código com fonte citada
 *   (faixas/tetos/tabela de taxa/subsídio em mcmv.ts) ou premissa explícita
 *   do simulador (ex.: parcela recomendada de ~30% da renda — recomendação,
 *   NÃO regra oficial da Caixa).
 * - "pendente-calibracao": parâmetro cuja estrutura existe, mas cujo valor
 *   oficial ainda não foi validado com simulações reais da Caixa. Enquanto
 *   estiver `null`, o cálculo NÃO afirma o número: ele sinaliza a pendência
 *   na interface e só aplica o parâmetro se o usuário informar o valor
 *   oficial (ex.: cota máxima ou seguros de uma simulação da Caixa).
 *
 * Para calibrar: preencher os valores a partir de simulações reais
 * registradas em `caixa-calibration.ts` (golden tests com tolerância de 2%)
 * e mudar o status para "documentado" citando a fonte.
 */

export type ParameterStatus = "documentado" | "pendente-calibracao";

export interface ParameterMeta {
  status: ParameterStatus;
  /** Fonte do valor (documento, tabela, premissa) ou o que falta coletar. */
  source: string;
}

export type PropertyKind = "novo" | "usado";

/** Modalidade da operação para fins de regra de cota/prazo. */
export type Modality = "mcmv" | "fora-do-mcmv";

/**
 * Regra de cota máxima de financiamento (loan-to-value) por modalidade e
 * condição. `maxLoanToValue: null` = cota ainda não validada para esse caso;
 * o cálculo não deve afirmar um teto pelo imóvel.
 */
export interface LoanToValueRule {
  modality: Modality;
  /** Faixa MCMV (1-4) quando modality === "mcmv"; null = qualquer faixa. */
  faixa: 1 | 2 | 3 | 4 | null;
  propertyKind: PropertyKind | null;
  maxLoanToValue: number | null;
  meta: ParameterMeta;
}

const PENDING_LTV: ParameterMeta = {
  status: "pendente-calibracao",
  source:
    "Cota máxima ainda não validada com simulações reais da Caixa. A antiga cota fixa de 80% foi removida por não ter fonte e gerar valores que não condizem com a realidade (caso reportado em 11/12/2026). Coletar a cota aprovada em simulações oficiais por faixa/tipo de imóvel.",
};

/**
 * Regras de cota por modalidade/condição. Todas pendentes de calibração:
 * nenhuma cota é afirmada até haver simulação real da Caixa que a sustente.
 * O usuário pode informar a cota oficial da simulação dele na tela — aí ela
 * é aplicada como parâmetro informado, não como regra do sistema.
 */
export const LOAN_TO_VALUE_RULES: LoanToValueRule[] = [
  { modality: "mcmv", faixa: 1, propertyKind: "novo", maxLoanToValue: null, meta: PENDING_LTV },
  { modality: "mcmv", faixa: 1, propertyKind: "usado", maxLoanToValue: null, meta: PENDING_LTV },
  { modality: "mcmv", faixa: 2, propertyKind: "novo", maxLoanToValue: null, meta: PENDING_LTV },
  { modality: "mcmv", faixa: 2, propertyKind: "usado", maxLoanToValue: null, meta: PENDING_LTV },
  { modality: "mcmv", faixa: 3, propertyKind: "novo", maxLoanToValue: null, meta: PENDING_LTV },
  { modality: "mcmv", faixa: 3, propertyKind: "usado", maxLoanToValue: null, meta: PENDING_LTV },
  { modality: "mcmv", faixa: 4, propertyKind: "novo", maxLoanToValue: null, meta: PENDING_LTV },
  { modality: "mcmv", faixa: 4, propertyKind: "usado", maxLoanToValue: null, meta: PENDING_LTV },
  {
    modality: "fora-do-mcmv",
    faixa: null,
    propertyKind: "novo",
    maxLoanToValue: null,
    meta: PENDING_LTV,
  },
  {
    modality: "fora-do-mcmv",
    faixa: null,
    propertyKind: "usado",
    maxLoanToValue: null,
    meta: PENDING_LTV,
  },
];

/** Busca a regra de cota mais específica para o caso. */
export function findLoanToValueRule(
  modality: Modality,
  faixa: 1 | 2 | 3 | 4 | null,
  propertyKind: PropertyKind | null,
  rules: LoanToValueRule[] = LOAN_TO_VALUE_RULES,
): LoanToValueRule | null {
  const score = (r: LoanToValueRule) =>
    (r.faixa != null && r.faixa === faixa ? 2 : r.faixa == null ? 0 : -10) +
    (r.propertyKind != null && r.propertyKind === propertyKind
      ? 1
      : r.propertyKind == null
        ? 0
        : -10);
  const candidates = rules.filter((r) => r.modality === modality && score(r) >= 0);
  if (candidates.length === 0) return null;
  return candidates.sort((a, b) => score(b) - score(a))[0] ?? null;
}

/** Componentes mensais da prestação além de amortização + juros. */
export interface MonthlyCharges {
  /** Seguro MIP mensal (R$). null = não informado/não calibrado. */
  mipMonthly: number | null;
  /** Seguro DFI mensal (R$). null = não informado/não calibrado. */
  dfiMonthly: number | null;
  /** Tarifa de administração mensal (R$). null = não informada/não calibrada. */
  adminFeeMonthly: number | null;
  /**
   * TR mensal (decimal, ex.: 0.001 = 0,1% a.m.) usada só para estimar a
   * correção do saldo no 1º mês. null = não informada (sem correção).
   */
  trMonthlyRate: number | null;
}

export const UNKNOWN_CHARGES: MonthlyCharges = {
  mipMonthly: null,
  dfiMonthly: null,
  adminFeeMonthly: null,
  trMonthlyRate: null,
};

/** true quando algum componente da prestação não foi informado. */
export function hasUnknownCharges(charges: MonthlyCharges): boolean {
  return (
    charges.mipMonthly == null ||
    charges.dfiMonthly == null ||
    charges.adminFeeMonthly == null ||
    charges.trMonthlyRate == null
  );
}

/** Soma dos componentes mensais conhecidos (seguros + tarifa). */
export function knownMonthlyCharges(charges: MonthlyCharges): number {
  return (charges.mipMonthly ?? 0) + (charges.dfiMonthly ?? 0) + (charges.adminFeeMonthly ?? 0);
}

export interface FinancingParameters {
  /**
   * Parcela recomendada como fração da renda bruta. Premissa do simulador
   * para orientar a conversa — não é o teto oficial de comprometimento da
   * Caixa (esse é pendente de calibração).
   */
  recommendedInstallmentRatio: number;
  /** Acima desta fração da renda, o veredito é "não cabe" (premissa do simulador). */
  tightInstallmentRatio: number;
  /** Teto oficial de comprometimento de renda da Caixa. null = pendente. */
  officialIncomeCommitmentRatio: number | null;
  officialIncomeCommitmentMeta: ParameterMeta;
  /**
   * Limite de idade + prazo (anos) para o prazo elegível.
   * null = pendente de calibração; com idade informada, o sistema avisa que
   * não consegue validar o prazo máximo em vez de afirmar um limite.
   */
  maxAgePlusTermYears: number | null;
  maxAgePlusTermMeta: ParameterMeta;
  /** Prazo máximo absoluto aceito pela interface (meses). */
  maxTermMonths: number;
  loanToValueRules: LoanToValueRule[];
  /**
   * Fatores do subsídio ainda não modelados (cidade/localidade, composição
   * familiar). null = pendente; a curva atual é só o fator renda.
   */
  subsidyRegionalFactor: number | null;
  subsidyFamilyFactor: number | null;
  subsidyFactorsMeta: ParameterMeta;
  /**
   * Teto do imóvel por município. null = usar o teto máximo nacional de
   * referência da faixa (mcmv.ts) avisando que o teto local pode ser menor.
   */
  municipalityPropertyCeiling: number | null;
  municipalityCeilingMeta: ParameterMeta;
}

export const DEFAULT_FINANCING_PARAMETERS: FinancingParameters = {
  recommendedInstallmentRatio: 0.3,
  tightInstallmentRatio: 0.35,
  officialIncomeCommitmentRatio: null,
  officialIncomeCommitmentMeta: {
    status: "pendente-calibracao",
    source:
      "Percentual oficial de comprometimento de renda da Caixa ainda não validado. Os 30% usados são recomendação do simulador, não regra oficial. Coletar o comprometimento aceito nas simulações reais.",
  },
  maxAgePlusTermYears: null,
  maxAgePlusTermMeta: {
    status: "pendente-calibracao",
    source:
      "Limite idade + prazo ainda não validado com fonte oficial/simulação real. Estrutura pronta: ao preencher este valor, o prazo é limitado automaticamente.",
  },
  maxTermMonths: 420,
  loanToValueRules: LOAN_TO_VALUE_RULES,
  subsidyRegionalFactor: null,
  subsidyFamilyFactor: null,
  subsidyFactorsMeta: {
    status: "pendente-calibracao",
    source:
      "Subsídio atual é aproximação do fator renda (IN MCID 48/2022, art. 53, conforme já documentado em mcmv.ts). Fatores de cidade/localidade e composição familiar ainda não modelados — coletar subsídios reais por município/composição para calibrar.",
  },
  municipalityPropertyCeiling: null,
  municipalityCeilingMeta: {
    status: "pendente-calibracao",
    source:
      "Teto do imóvel varia por município; o código usa o teto máximo nacional de referência da faixa. Coletar o teto vigente para Fortaleza/região metropolitana.",
  },
};

/** Mescla parâmetros informados (ex.: de uma simulação oficial) sobre o padrão. */
export function resolveParameters(overrides?: Partial<FinancingParameters>): FinancingParameters {
  return { ...DEFAULT_FINANCING_PARAMETERS, ...(overrides ?? {}) };
}

/**
 * Prazo elegível (meses) a partir do prazo desejado e da idade do comprador
 * mais velho. Sem limite idade+prazo calibrado, devolve o prazo desejado e
 * sinaliza que a elegibilidade não pôde ser validada.
 */
export function eligibleTermMonths(input: {
  desiredMonths: number;
  oldestBuyerAge?: number | null;
  parameters?: FinancingParameters;
}): { months: number; cappedByAge: boolean; ageNotValidated: boolean } {
  const params = input.parameters ?? DEFAULT_FINANCING_PARAMETERS;
  const desired = Math.max(1, Math.min(params.maxTermMonths, Math.round(input.desiredMonths) || 1));
  const age = input.oldestBuyerAge ?? null;
  if (age == null || age <= 0) {
    return { months: desired, cappedByAge: false, ageNotValidated: true };
  }
  if (params.maxAgePlusTermYears == null) {
    return { months: desired, cappedByAge: false, ageNotValidated: true };
  }
  const maxByAge = Math.max(1, Math.floor((params.maxAgePlusTermYears - age) * 12));
  return {
    months: Math.min(desired, maxByAge),
    cappedByAge: maxByAge < desired,
    ageNotValidated: false,
  };
}
