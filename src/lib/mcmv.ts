/**
 * Modo MCMV / "Cabe no bolso" — estimativas para o primeiro imóvel.
 *
 * ATENÇÃO: todos os valores aqui são ESTIMATIVAS para orientar a conversa
 * com o cliente. As faixas, os tetos e os subsídios mudam por decisão do
 * governo e do agente financeiro. Os valores oficiais da Caixa prevalecem
 * e nada aqui é garantia de aprovação de crédito.
 *
 * Valores de referência usados (regras urbanas do MCMV vigentes em 2026,
 * conforme compilados públicos da Caixa / Ministério das Cidades):
 * - Faixa 1: renda bruta familiar até R$ 3.200 · teto do imóvel R$ 275.000
 * - Faixa 2: R$ 3.200,01 a R$ 5.000 · teto do imóvel R$ 275.000
 * - Faixa 3: R$ 5.000,01 a R$ 9.600 · teto do imóvel R$ 400.000
 * - Faixa 4: R$ 9.600,01 a R$ 13.000 · teto do imóvel R$ 600.000
 * - Subsídio de até R$ 55.000 nas Faixas 1 e 2, caindo conforme a renda
 *   sobe e zerando por volta de R$ 5.000; Faixas 3 e 4 sem subsídio direto.
 * - Tetos de imóvel variam por localidade — os valores acima são os
 *   máximos de referência.
 */

export interface McmvBand {
  faixa: 1 | 2 | 3 | 4;
  label: string;
  minIncome: number;
  maxIncome: number;
  /** Teto de referência do valor do imóvel (R$). */
  propertyCeiling: number;
  /** Subsídio máximo da faixa (R$). */
  maxSubsidy: number;
}

export const MCMV_BANDS: McmvBand[] = [
  {
    faixa: 1,
    label: "Faixa 1",
    minIncome: 0,
    maxIncome: 3200,
    propertyCeiling: 275000,
    maxSubsidy: 55000,
  },
  {
    faixa: 2,
    label: "Faixa 2",
    minIncome: 3200.01,
    maxIncome: 5000,
    propertyCeiling: 275000,
    maxSubsidy: 55000,
  },
  {
    faixa: 3,
    label: "Faixa 3",
    minIncome: 5000.01,
    maxIncome: 9600,
    propertyCeiling: 400000,
    maxSubsidy: 0,
  },
  {
    faixa: 4,
    label: "Faixa 4",
    minIncome: 9600.01,
    maxIncome: 13000,
    propertyCeiling: 600000,
    maxSubsidy: 0,
  },
];

/** Parcela máxima recomendada: ~30% da renda bruta familiar. */
export const MAX_INSTALLMENT_RATIO = 0.3;
/** Acima de 35% da renda a parcela é considerada fora do bolso. */
export const TIGHT_INSTALLMENT_RATIO = 0.35;
/**
 * Estimativa de custos de ITBI + registro/cartório: ~4% do valor do imóvel.
 * Varia por município e cartório — é só uma estimativa.
 */
export const ITBI_REGISTRY_RATE = 0.04;

export const MCMV_DISCLAIMER =
  "Valores estimados. Os valores oficiais da Caixa prevalecem e nada aqui é garantia de aprovação de crédito.";

/** Faixa do MCMV pela renda bruta familiar mensal; null quando acima do programa. */
export function getMcmvBand(grossIncome: number): McmvBand | null {
  if (!Number.isFinite(grossIncome) || grossIncome <= 0) return null;
  return MCMV_BANDS.find((b) => grossIncome >= b.minIncome && grossIncome <= b.maxIncome) ?? null;
}

/**
 * Subsídio estimado (R$).
 * Faixa 1: R$ 55.000. Faixa 2: cai linearmente de R$ 55.000 (renda R$ 3.200)
 * até R$ 0 (renda R$ 5.000). Faixas 3 e 4: sem subsídio direto.
 * O valor real depende da cidade, da composição familiar e da análise da Caixa.
 */
export function estimateSubsidy(grossIncome: number): number {
  const band = getMcmvBand(grossIncome);
  if (band == null || band.faixa === 3 || band.faixa === 4) return 0;
  if (band.faixa === 1) return 55000;
  // Faixa 2: interpolação linear 55.000 -> 0 entre R$ 3.200 e R$ 5.000.
  const t = (grossIncome - 3200) / (5000 - 3200);
  return Math.max(0, Math.round(55000 * (1 - Math.min(1, Math.max(0, t)))));
}

export type McmvVerdict = "cabe" | "apertado" | "nao-cabe" | "fora-do-teto" | "sem-dados";

export const MCMV_VERDICT_LABEL: Record<McmvVerdict, string> = {
  cabe: "Cabe no bolso",
  apertado: "Fica apertado",
  "nao-cabe": "Não cabe com essa renda",
  "fora-do-teto": "Acima do teto do MCMV",
  "sem-dados": "Preencha os dados",
};

export interface McmvInput {
  grossIncome: number;
  propertyValue: number;
  downPayment: number;
  /** 1ª parcela da simulação (SAC ou PRICE, conforme o modo escolhido). */
  firstInstallment: number;
}

export interface McmvResult {
  band: McmvBand | null;
  maxInstallment: number;
  subsidy: number;
  financedAmount: number;
  /** Entrada disponível + subsídio estimado. */
  totalEntry: number;
  itbiRegistryCosts: number;
  /** Entrada + custos estimados de ITBI/registro: o que precisa ter em mãos. */
  cashNeeded: number;
  /** Parcela como % da renda bruta. */
  installmentRatio: number;
  withinCeiling: boolean;
  verdict: McmvVerdict;
}

export function computeMcmv(input: McmvInput): McmvResult {
  const { grossIncome, propertyValue, downPayment, firstInstallment } = input;
  const band = getMcmvBand(grossIncome);
  const maxInstallment = Math.max(0, grossIncome * MAX_INSTALLMENT_RATIO);
  const subsidy = estimateSubsidy(grossIncome);
  const financedAmount = Math.max(0, propertyValue - downPayment - subsidy);
  const totalEntry = downPayment + subsidy;
  const itbiRegistryCosts = Math.max(0, propertyValue * ITBI_REGISTRY_RATE);
  const cashNeeded = downPayment + itbiRegistryCosts;
  const installmentRatio = grossIncome > 0 ? firstInstallment / grossIncome : 0;
  const withinCeiling = band != null && propertyValue > 0 && propertyValue <= band.propertyCeiling;

  let verdict: McmvVerdict = "sem-dados";
  if (grossIncome <= 0 || propertyValue <= 0 || firstInstallment <= 0) {
    verdict = "sem-dados";
  } else if (band == null) {
    verdict = "sem-dados";
  } else if (!withinCeiling) {
    verdict = "fora-do-teto";
  } else if (installmentRatio <= MAX_INSTALLMENT_RATIO) {
    verdict = "cabe";
  } else if (installmentRatio <= TIGHT_INSTALLMENT_RATIO) {
    verdict = "apertado";
  } else {
    verdict = "nao-cabe";
  }

  return {
    band,
    maxInstallment,
    subsidy,
    financedAmount,
    totalEntry,
    itbiRegistryCosts,
    cashNeeded,
    installmentRatio,
    withinCeiling,
    verdict,
  };
}

/** Resumo curto em pt-BR para copiar e enviar no WhatsApp. */
export function buildMcmvSummary(input: {
  clientName?: string | undefined;
  system: string;
  result: McmvResult;
  firstInstallment: number;
  propertyValue: number;
  grossIncome: number;
  downPayment: number;
}): string {
  const { result, firstInstallment, propertyValue, grossIncome, downPayment, system } = input;
  const lines = [
    `Simulação MCMV — Felipe Mesquita`,
    input.clientName ? `Cliente: ${input.clientName}` : null,
    `Valor do imóvel: ${brlLocal(propertyValue)}`,
    `Renda familiar bruta: ${brlLocal(grossIncome)}`,
    result.band ? `Faixa MCMV (estimada): ${result.band.label}` : `Faixa MCMV: acima do programa`,
    `Subsídio estimado: ${brlLocal(result.subsidy)}`,
    `Entrada disponível: ${brlLocal(downPayment)}`,
    `Valor a financiar (estimado): ${brlLocal(result.financedAmount)}`,
    `Custos estimados de ITBI/registro: ${brlLocal(result.itbiRegistryCosts)}`,
    `1ª parcela estimada (${system}): ${brlLocal(firstInstallment)}`,
    `Parcela máxima recomendada (~30% da renda): ${brlLocal(result.maxInstallment)}`,
    `Veredito: ${MCMV_VERDICT_LABEL[result.verdict]}`,
    ``,
    `*${MCMV_DISCLAIMER}*`,
  ].filter((l) => l !== null);
  return lines.join("\n");
}

const brlLocal = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 });
