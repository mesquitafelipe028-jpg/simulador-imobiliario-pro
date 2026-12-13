/**
 * Estrutura de calibração com simulações reais da Caixa.
 *
 * Cada simulação oficial coletada (canal de financiamento da Caixa ou
 * proposta MRV/Tenda) vira um caso aqui e um teste automatizado
 * (caixa-calibration.test.ts) com tolerância de até 2% nos valores
 * comparáveis — somente quando os componentes comparados forem
 * equivalentes (ex.: prestação completa só compara se seguros/tarifa/TR do
 * caso forem alimentados no cálculo).
 *
 * Como coletar (4-6 casos variando a renda, imóvel na faixa que o corretor
 * mais vende em Fortaleza/região metropolitana): registrar os campos abaixo
 * a partir do print/PDF da simulação, sem nome do cliente. Depois de
 * preencher os casos, calibrar os parâmetros pendentes em
 * financing-parameters.ts (cota por modalidade, seguros/tarifa, limite
 * idade+prazo, fatores do subsídio, teto municipal) até os testes passarem
 * dentro da tolerância — sem ajustar fórmula por tentativa e erro.
 */
import type { System } from "./amortization.ts";
import type { MonthlyCharges, PropertyKind } from "./financing-parameters.ts";
import { computeReverse, type ReverseResult } from "./reverse-calculator.ts";

/** Tolerância de comparação dos casos reais: até 2%. */
export const CALIBRATION_TOLERANCE = 0.02;

export interface CaixaSimulationCase {
  /** Identificação do caso (ex.: "caixa-2026-12-renda-3500-novo"). */
  id: string;
  /** Data da simulação oficial (ISO) e origem (canal Caixa, MRV, Tenda...). */
  simulatedAt: string;
  source: string;
  // Entradas
  grossIncome: number;
  municipality: string;
  oldestBuyerAge: number;
  propertyValue: number;
  propertyKind: PropertyKind;
  /** Modalidade exibida na simulação oficial (ex.: "MCMV Faixa 2", "SBPE"). */
  modality: string;
  downPayment: number;
  fgtsAvailable: number;
  builderInstallmentEntry: number;
  fgtsContributor3Years: boolean;
  // Resultados oficiais
  subsidy: number;
  financedAmount: number;
  /** Taxa exibida (% a.a.) e se é nominal ou efetiva, como consta na simulação. */
  annualRate: number;
  rateKind: "nominal" | "efetiva" | "nao-informado";
  months: number;
  system: System;
  /** 1ª prestação completa oficial (com seguros/tarifa). */
  firstInstallmentTotal: number;
  /** Decomposição oficial, quando exibida. */
  charges: MonthlyCharges;
  /** Cota aprovada (% do imóvel), quando exibida ou derivável. */
  loanToValuePct: number | null;
}

/**
 * Casos reais coletados. VAZIO por enquanto: nenhuma simulação oficial da
 * Caixa foi coletada ainda (Felipe vai gerar). Não preencher com valores
 * estimados — só com dados de simulações reais.
 */
export const CAIXA_CALIBRATION_CASES: CaixaSimulationCase[] = [];

/**
 * Caso de DIVERGÊNCIA reportado pelo dono em 11/12/2026 — NÃO é verdade
 * Caixa. Serve só para documentar o erro da versão anterior (cota fixa de
 * 80%, cotista presumido, sem seguros): renda R$ 3.500, entrada R$ 20.000,
 * FGTS R$ 0, imóvel R$ 180.000 → sistema antigo dizia financiável
 * R$ 144.000, parcela R$ 957,95, subsídio R$ 2.647, faltavam R$ 13.353.
 * O dono avaliou que os valores não condizem com a realidade.
 */
export const REPORTED_DIVERGENCE_CASE = {
  reportedAt: "2026-12-11",
  input: { grossIncome: 3500, downPayment: 20000, fgtsAvailable: 0, propertyValue: 180000 },
  oldSystemOutput: {
    financedAmount: 144000,
    firstInstallment: 957.95,
    subsidy: 2647,
    requiredEntry: 33353,
    missingEntry: 13353,
  },
  note: "Saída do sistema antigo, rejeitada pelo dono. Não usar como referência de calibração.",
} as const;

export interface CalibrationComparison {
  caseId: string;
  /** Divergências relativas (calculado vs. oficial) por campo comparável. */
  divergences: { field: string; calculated: number; official: number; relativeDiff: number }[];
  /** true quando todos os campos comparáveis estão dentro da tolerância. */
  withinTolerance: boolean;
  result: ReverseResult;
}

/**
 * Roda a calculadora reversa alimentada com os parâmetros oficiais do caso
 * (subsídio, cota, seguros/tarifa/TR informados) e compara financiável e
 * 1ª prestação com os valores oficiais, tolerância de 2%.
 */
export function compareWithCaixaCase(c: CaixaSimulationCase): CalibrationComparison {
  const result = computeReverse({
    grossIncome: c.grossIncome,
    downPayment: c.downPayment,
    fgtsAvailable: c.fgtsAvailable,
    builderInstallmentEntry: c.builderInstallmentEntry,
    propertyValue: c.propertyValue,
    propertyKind: c.propertyKind,
    fgtsContributor: c.fgtsContributor3Years,
    oldestBuyerAge: c.oldestBuyerAge,
    system: c.system,
    months: c.months,
    officialLoanToValuePct: c.loanToValuePct,
    officialSubsidy: c.subsidy,
    charges: c.charges,
  });
  const fields: { field: string; calculated: number; official: number }[] = [
    { field: "financedAmount", calculated: result.financedAmount, official: c.financedAmount },
    {
      field: "firstInstallmentTotal",
      calculated: result.firstInstallment,
      official: c.firstInstallmentTotal,
    },
  ];
  const divergences = fields.map((f) => ({
    ...f,
    relativeDiff: f.official !== 0 ? Math.abs(f.calculated - f.official) / Math.abs(f.official) : 0,
  }));
  return {
    caseId: c.id,
    divergences,
    withinTolerance: divergences.every((d) => d.relativeDiff <= CALIBRATION_TOLERANCE),
    result,
  };
}
