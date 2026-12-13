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
 *   máximos de referência (teto municipal: pendente de calibração, ver
 *   financing-parameters.ts).
 *
 * Correções da auditoria de 13/12/2026:
 * - O Modo MCMV calcula a PRÓPRIA prestação (taxa da faixa no Nordeste,
 *   sistema/prazo escolhidos, componentes separados), sem depender da
 *   simulação principal.
 * - Cotista FGTS não é mais presumido: sem resposta, usa a taxa sem o
 *   desconto e avisa.
 * - O teto do imóvel é validado ANTES de aplicar subsídio: imóvel acima do
 *   teto da faixa não recebe subsídio estimado.
 * - Seguros MIP/DFI, tarifa e TR entram como componentes separados quando
 *   informados; quando não informados, a prestação é sinalizada como parcial.
 * - Idade do comprador mais velho entra no prazo elegível (limite
 *   idade+prazo pendente de calibração — ver financing-parameters.ts).
 */
import {
  firstInstallmentBreakdown,
  type InstallmentBreakdown,
  type System,
} from "./amortization.ts";
import {
  eligibleTermMonths,
  hasUnknownCharges,
  resolveParameters,
  UNKNOWN_CHARGES,
  type FinancingParameters,
  type MonthlyCharges,
  type PropertyKind,
} from "./financing-parameters.ts";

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

/**
 * Parcela máxima RECOMENDADA pelo simulador: ~30% da renda bruta familiar.
 * É uma premissa de orientação, não o teto oficial de comprometimento da
 * Caixa (pendente de calibração em financing-parameters.ts).
 */
export const MAX_INSTALLMENT_RATIO = 0.3;
/** Acima de 35% da renda a parcela é considerada fora do bolso (premissa do simulador). */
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

export interface SubsidyEstimate {
  amount: number;
  /** "estimado" = curva do fator renda; "informado" = valor oficial digitado; "sem-subsidio" = não se aplica. */
  kind: "estimado" | "informado" | "sem-subsidio";
  /** Motivo quando não há subsídio, ou pendências da estimativa. */
  notes: string[];
}

/**
 * Subsídio estimado (R$), aproximação da fórmula do FGTS (IN MCID 48/2022,
 * art. 53): fator renda máximo de R$ 50.000 até R$ 1.750, caindo em curva
 * até R$ 1.900 em R$ 3.700; só para renda até R$ 4.000. O valor real ainda
 * recebe fatores de cidade, imóvel e composição familiar — pendentes de
 * calibração (financing-parameters.ts), por isso aqui é só uma ordem de
 * grandeza, com teto de R$ 55.000 fora da Região Norte.
 * Renda de R$ 2.900, por exemplo, fica em torno de R$ 11 mil, não R$ 55 mil.
 *
 * O teto do imóvel é validado antes: imóvel acima do teto da faixa (ou do
 * teto municipal informado) não recebe subsídio estimado.
 */
export function estimateSubsidyDetail(input: {
  grossIncome: number;
  propertyValue?: number;
  band?: McmvBand | null;
  /** Subsídio oficial de uma simulação da Caixa, quando informado. */
  officialSubsidy?: number | null;
  parameters?: FinancingParameters;
}): SubsidyEstimate {
  const params = input.parameters ?? resolveParameters();
  const band = input.band ?? getMcmvBand(input.grossIncome);
  const ceiling = params.municipalityPropertyCeiling ?? band?.propertyCeiling ?? null;
  const withinCeiling =
    ceiling == null ||
    input.propertyValue == null ||
    input.propertyValue <= 0 ||
    input.propertyValue <= ceiling;

  if (!withinCeiling) {
    return {
      amount: 0,
      kind: "sem-subsidio",
      notes: ["Imóvel acima do teto da faixa: subsídio não aplicado."],
    };
  }
  if (input.officialSubsidy != null && input.officialSubsidy >= 0) {
    return { amount: input.officialSubsidy, kind: "informado", notes: [] };
  }
  const grossIncome = input.grossIncome;
  if (!Number.isFinite(grossIncome) || grossIncome <= 0 || grossIncome > 4000) {
    return { amount: 0, kind: "sem-subsidio", notes: [] };
  }
  const base =
    grossIncome <= 1750
      ? 50000
      : 1900 + (48100 * Math.pow(3700 - grossIncome, 2)) / Math.pow(1950, 2);
  let estimated = Math.round(base * 1.1);
  // Fatores regional/familiar só entram quando calibrados/informados.
  if (params.subsidyRegionalFactor != null) {
    estimated = Math.round(estimated * params.subsidyRegionalFactor);
  }
  if (params.subsidyFamilyFactor != null) {
    estimated = Math.round(estimated * params.subsidyFamilyFactor);
  }
  if (estimated < 1500) return { amount: 0, kind: "sem-subsidio", notes: [] };
  const notes: string[] = [];
  if (params.subsidyRegionalFactor == null || params.subsidyFamilyFactor == null) {
    notes.push(
      "Subsídio estimado só pelo fator renda; fatores de cidade e composição familiar ainda não calibrados.",
    );
  }
  if (params.municipalityPropertyCeiling == null) {
    notes.push(
      "Teto do imóvel usado é o máximo nacional da faixa; o teto do município pode ser menor.",
    );
  }
  return { amount: Math.min(55000, estimated), kind: "estimado", notes };
}

/** Compatibilidade: só o valor do subsídio estimado pelo fator renda. */
export function estimateSubsidy(grossIncome: number): number {
  return estimateSubsidyDetail({ grossIncome }).amount;
}

/**
 * Taxa nominal MCMV no Nordeste por renda (Ministério das Cidades, linha
 * financiada). Cotista do FGTS (3 anos ou mais) paga ~0,5 p.p. menos até a
 * Faixa 3. Acima de R$ 13.000 não é MCMV: retorna null.
 *
 * `fgtsContributor` NÃO é presumido: o padrão é `false` (sem desconto).
 * Quem chama deve perguntar ao cliente; `null` (não informado) também não
 * recebe o desconto.
 */
export function mcmvRateNorthEast(
  grossIncome: number,
  fgtsContributor: boolean | null = false,
): number | null {
  if (!Number.isFinite(grossIncome) || grossIncome <= 0) return null;
  const discount = fgtsContributor === true ? 0.5 : 0;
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
  /** Entrada disponível em dinheiro. */
  downPayment: number;
  /** FGTS disponível para a entrada (separado da entrada em dinheiro). */
  fgtsAvailable?: number;
  /** Entrada parcelada com a construtora (separada do dinheiro em mãos). */
  builderInstallmentEntry?: number;
  /** Trabalha há 3 anos ou mais sob regime do FGTS? null = não informado. */
  fgtsContributor?: boolean | null;
  /** Idade do comprador mais velho (prazo elegível). */
  oldestBuyerAge?: number | null;
  propertyKind?: PropertyKind | null;
  /** Sistema escolhido para a prestação própria do Modo MCMV. */
  system?: System;
  /** Prazo desejado (meses) para a prestação própria do Modo MCMV. */
  months?: number;
  /** Seguros/tarifa/TR informados de uma simulação oficial, se houver. */
  charges?: MonthlyCharges;
  /** Subsídio oficial informado, se houver. */
  officialSubsidy?: number | null;
  parameters?: Partial<FinancingParameters>;
}

export interface McmvResult {
  band: McmvBand | null;
  maxInstallment: number;
  subsidy: number;
  subsidyKind: SubsidyEstimate["kind"];
  financedAmount: number;
  /** Entrada em dinheiro + FGTS + entrada parcelada + subsídio. */
  totalEntry: number;
  /** Entrada em dinheiro + FGTS (o que precisa ter em mãos, sem parcelada/subsídio). */
  cashEntry: number;
  builderInstallmentEntry: number;
  itbiRegistryCosts: number;
  /** Entrada em dinheiro + FGTS + custos estimados de ITBI/registro. */
  cashNeeded: number;
  /** Taxa MCMV Nordeste usada na prestação própria (% a.a.); null fora do programa. */
  annualRate: number | null;
  system: System;
  /** Prazo usado na prestação própria (após limite de idade, se calibrado). */
  months: number;
  /** Decomposição da 1ª prestação calculada pelo próprio Modo MCMV. */
  installment: InstallmentBreakdown;
  /** Prestação como % da renda bruta. */
  installmentRatio: number;
  withinCeiling: boolean;
  verdict: McmvVerdict;
  /** Pendências/premissas que a interface deve exibir junto do resultado. */
  warnings: string[];
}

export function computeMcmv(input: McmvInput): McmvResult {
  const params = resolveParameters(input.parameters);
  const grossIncome = Math.max(0, input.grossIncome || 0);
  const propertyValue = Math.max(0, input.propertyValue || 0);
  const downPayment = Math.max(0, input.downPayment || 0);
  const fgtsAvailable = Math.max(0, input.fgtsAvailable ?? 0);
  const builderInstallmentEntry = Math.max(0, input.builderInstallmentEntry ?? 0);
  const fgtsContributor = input.fgtsContributor ?? null;
  const system: System = input.system ?? "SAC";
  const charges = input.charges ?? UNKNOWN_CHARGES;
  const warnings: string[] = [];

  const band = getMcmvBand(grossIncome);
  const ceiling = params.municipalityPropertyCeiling ?? band?.propertyCeiling ?? null;
  const withinCeiling =
    band != null && propertyValue > 0 && ceiling != null && propertyValue <= ceiling;

  // Teto validado ANTES do subsídio.
  const subsidyEstimate = estimateSubsidyDetail({
    grossIncome,
    propertyValue,
    band,
    officialSubsidy: input.officialSubsidy ?? null,
    parameters: params,
  });
  const subsidy = subsidyEstimate.amount;
  warnings.push(...subsidyEstimate.notes);

  const cashEntry = downPayment + fgtsAvailable;
  const totalEntry = cashEntry + builderInstallmentEntry + subsidy;
  const financedAmount = Math.max(0, propertyValue - totalEntry);
  const maxInstallment = grossIncome * params.recommendedInstallmentRatio;
  const itbiRegistryCosts = propertyValue * ITBI_REGISTRY_RATE;
  const cashNeeded = cashEntry + itbiRegistryCosts;

  // Prestação própria do Modo MCMV: taxa da faixa, sem depender da
  // simulação principal. Cotista não presumido.
  const annualRate = mcmvRateNorthEast(grossIncome, fgtsContributor);
  if (fgtsContributor == null && band != null && band.faixa <= 3) {
    warnings.push(
      "Não informado se trabalha há 3 anos ou mais sob regime do FGTS: taxa calculada sem o desconto de cotista.",
    );
  }
  const term = eligibleTermMonths({
    desiredMonths: input.months ?? 360,
    oldestBuyerAge: input.oldestBuyerAge ?? null,
    parameters: params,
  });
  if (term.cappedByAge) {
    warnings.push(`Prazo limitado a ${term.months} meses pelo limite de idade + prazo.`);
  } else if (term.ageNotValidated && (input.oldestBuyerAge ?? 0) > 0) {
    warnings.push(
      "Idade informada, mas o limite de idade + prazo ainda não foi calibrado: prazo máximo elegível não validado.",
    );
  }
  const installment =
    annualRate != null && financedAmount > 0
      ? firstInstallmentBreakdown({
          principal: financedAmount,
          annualRate,
          months: term.months,
          system,
          charges,
        })
      : firstInstallmentBreakdown({
          principal: 0,
          annualRate: annualRate ?? 0,
          months: term.months,
          system,
          charges,
        });
  if (financedAmount > 0 && hasUnknownCharges(charges)) {
    warnings.push(
      `Prestação parcial: não inclui ${installment.unknownComponents.join(", ")} (valores ainda não informados/calibrados).`,
    );
  }
  const installmentRatio = grossIncome > 0 ? installment.total / grossIncome : 0;

  let verdict: McmvVerdict = "sem-dados";
  if (grossIncome <= 0 || propertyValue <= 0) {
    verdict = "sem-dados";
  } else if (band == null) {
    verdict = "sem-dados";
  } else if (!withinCeiling) {
    verdict = "fora-do-teto";
  } else if (financedAmount <= 0) {
    verdict = "cabe";
  } else if (installmentRatio <= params.recommendedInstallmentRatio) {
    verdict = "cabe";
  } else if (installmentRatio <= params.tightInstallmentRatio) {
    verdict = "apertado";
  } else {
    verdict = "nao-cabe";
  }

  return {
    band,
    maxInstallment,
    subsidy,
    subsidyKind: subsidyEstimate.kind,
    financedAmount,
    totalEntry,
    cashEntry,
    builderInstallmentEntry,
    itbiRegistryCosts,
    cashNeeded,
    annualRate,
    system,
    months: term.months,
    installment,
    installmentRatio,
    withinCeiling,
    verdict,
    warnings,
  };
}

/** Resumo curto em pt-BR para copiar e enviar no WhatsApp. */
export function buildMcmvSummary(input: {
  clientName?: string | undefined;
  result: McmvResult;
  propertyValue: number;
  grossIncome: number;
  downPayment: number;
}): string {
  const { result, propertyValue, grossIncome, downPayment } = input;
  const lines = [
    `Simulação MCMV — Felipe Mesquita`,
    input.clientName ? `Cliente: ${input.clientName}` : null,
    `Valor do imóvel: ${brlLocal(propertyValue)}`,
    `Renda familiar bruta: ${brlLocal(grossIncome)}`,
    result.band ? `Faixa MCMV (estimada): ${result.band.label}` : `Faixa MCMV: acima do programa`,
    `Subsídio ${result.subsidyKind === "informado" ? "informado" : "estimado"}: ${brlLocal(result.subsidy)}`,
    `Entrada disponível: ${brlLocal(downPayment)}`,
    ...(result.builderInstallmentEntry > 0
      ? [`Entrada parcelada com a construtora: ${brlLocal(result.builderInstallmentEntry)}`]
      : []),
    `Valor a financiar (estimado): ${brlLocal(result.financedAmount)}`,
    `Custos estimados de ITBI/registro: ${brlLocal(result.itbiRegistryCosts)}`,
    `1ª prestação estimada (${result.system}, ${result.months} meses): ${brlLocal(result.installment.total)}`,
    ...(result.installment.unknownComponents.length > 0
      ? [`(sem ${result.installment.unknownComponents.join(", ")})`]
      : []),
    `Parcela máxima recomendada (~30% da renda): ${brlLocal(result.maxInstallment)}`,
    `Veredito: ${MCMV_VERDICT_LABEL[result.verdict]}`,
    ``,
    `*${MCMV_DISCLAIMER}*`,
  ].filter((l) => l !== null);
  return lines.join("\n");
}

const brlLocal = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 });
