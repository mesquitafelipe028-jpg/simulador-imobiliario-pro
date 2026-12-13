/**
 * Golden tests de calibração com simulações reais da Caixa.
 * Rodar: node --test src/lib/caixa-calibration.test.ts
 *
 * Enquanto CAIXA_CALIBRATION_CASES estiver vazio (nenhuma simulação oficial
 * coletada ainda), estes testes garantem a estrutura: tolerância de 2%,
 * caso de divergência documentado e comparação funcionando com um caso
 * sintético de equivalência (mesmos componentes alimentados → divergência
 * zero por construção; NÃO é um caso real).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CAIXA_CALIBRATION_CASES,
  CALIBRATION_TOLERANCE,
  REPORTED_DIVERGENCE_CASE,
  compareWithCaixaCase,
  type CaixaSimulationCase,
} from "./caixa-calibration.ts";
import { computeReverse } from "./reverse-calculator.ts";

test("tolerância de calibração é de até 2%", () => {
  assert.equal(CALIBRATION_TOLERANCE, 0.02);
});

test("casos reais coletados reproduzem a Caixa dentro da tolerância", () => {
  // Sem casos coletados ainda, o teste passa vacuamente e deve ser
  // preenchido assim que as simulações oficiais forem registradas.
  for (const c of CAIXA_CALIBRATION_CASES) {
    const cmp = compareWithCaixaCase(c);
    assert.ok(
      cmp.withinTolerance,
      `Caso ${c.id} fora da tolerância: ${JSON.stringify(cmp.divergences)}`,
    );
  }
});

test("caso de divergência documentado não é tratado como verdade Caixa", () => {
  assert.equal(REPORTED_DIVERGENCE_CASE.input.grossIncome, 3500);
  const r = computeReverse(REPORTED_DIVERGENCE_CASE.input);
  // A saída antiga (144.000 pela cota fixa de 80%) não se repete.
  assert.notEqual(
    Math.round(r.financedAmount),
    REPORTED_DIVERGENCE_CASE.oldSystemOutput.financedAmount,
  );
  assert.equal(r.maxFinanciableByProperty, null);
});

test("comparação com componentes equivalentes alimentados fecha em ~0 (caso sintético)", () => {
  // Caso sintético apenas para exercitar a estrutura: os valores "oficiais"
  // são gerados pelo próprio cálculo com os mesmos componentes informados.
  const charges = { mipMonthly: 80, dfiMonthly: 30, adminFeeMonthly: 25, trMonthlyRate: 0 };
  const base = computeReverse({
    grossIncome: 5000,
    downPayment: 70000,
    propertyValue: 250000,
    fgtsContributor: false,
    officialLoanToValuePct: 90,
    officialSubsidy: 0,
    charges,
  });
  const synthetic: CaixaSimulationCase = {
    id: "sintetico-estrutura",
    simulatedAt: "2026-12-13",
    source: "sintético (não é simulação real)",
    grossIncome: 5000,
    municipality: "Fortaleza",
    oldestBuyerAge: 35,
    propertyValue: 250000,
    propertyKind: "novo",
    modality: "MCMV Faixa 2",
    downPayment: 70000,
    fgtsAvailable: 0,
    builderInstallmentEntry: 0,
    fgtsContributor3Years: false,
    subsidy: 0,
    financedAmount: base.financedAmount,
    annualRate: base.annualRate,
    rateKind: "nao-informado",
    months: 360,
    system: "SAC",
    firstInstallmentTotal: base.firstInstallment,
    charges,
    loanToValuePct: 90,
  };
  const cmp = compareWithCaixaCase(synthetic);
  assert.ok(cmp.withinTolerance);
  assert.ok(cmp.divergences.every((d) => d.relativeDiff < 0.0001));
});
