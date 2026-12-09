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
 * Subsídio estimado (R$), aproximação da fórmula do FGTS (IN MCID 48/2022,
 * art. 53): fator renda máximo de R$ 50.000 até R$ 1.750, caindo em curva
 * até R$ 1.900 em R$ 3.700; só para renda até R$ 4.000. O valor real ainda
 * recebe fatores de cidade, imóvel e composição familiar — por isso aqui é
 * só uma ordem de grandeza, com teto de R$ 55.000 fora da Região Norte.
 * Renda de R$ 2.900, por exemplo, fica em torno de R$ 11 mil, não R$ 55 mil.
 */
export function estimateSubsidy(grossIncome: number): number {
  if (!Number.isFinite(grossIncome) || grossIncome <= 0 || grossIncome > 4000) return 0;
  const base =
    grossIncome <= 1750
      ? 50000
      : 1900 + (48100 * Math.pow(3700 - grossIncome, 2)) / Math.pow(1950, 2);
  const estimated = Math.round(base * 1.1);
  if (estimated < 1500) return 0;
  return Math.min(55000, estimated);
}

/**
 * Taxa nominal MCMV no Nordeste por renda (Ministério das Cidades, linha
 * financiada). Cotista do FGTS (3 anos ou mais) paga ~0,5 p.p. menos até a
 * Faixa 3. Acima de R$ 13.000 não é MCMV: retorna null.
 */
export function mcmvRateNorthEast(grossIncome: number, fgtsContributor = true): number | null {
  if (!Number.isFinite(grossIncome) || grossIncome <= 0) return null;
  const discount = fgtsContributor ? 0.5 : 0;
  if (grossIncome <= 2160) return 4.5 - discount;
  if (grossIncome <= 2850) return 4.75 - discount;
  if (grossIncome <= 3200) return 5.0 - discount;
  if (grossIncome <= 3500) return 5.25 - discount;
  if (grossIncome <= 4000) return 6.0 - discount;
  if (grossIncome <= 5000) return 7.0 - discount;
  if (grossIncome <= 9600) return 8.16 - discount;
  if (grossIncome <= 13000) return 10.0;
  return null;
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
