/**
 * Testes da calculadora reversa — valores conferidos à mão.
 * Rodar: node --test src/lib/reverse-calculator.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeReverse, sacFirstInstallment } from "./reverse-calculator.ts";
import { simulate, defaultExtra } from "./amortization.ts";

const near = (actual: number, expected: number, tol = 1) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${actual} deveria ser ~${expected}`);

test("1ª parcela SAC bate com o simulador principal", () => {
  const viaSimulate = simulate({
    principal: 240000,
    annualRate: 10,
    months: 360,
    system: "SAC",
    manual: defaultExtra(12),
    fgts: defaultExtra(24),
    overrides: {},
  }).firstInstallment;
  near(sacFirstInstallment(240000, 10, 360), viaSimulate, 0.01);
  // À mão: 240000/360 = 666,67; juros mês 1 = 240000 × ((1,10)^(1/12) − 1) ≈ 1.913,79
  near(sacFirstInstallment(240000, 10, 360), 2580.46, 0.5);
});

test("exemplo renda 10.000 / entrada 50.000 / imóvel 300.000", () => {
  // Faixa 4 → taxa MCMV Nordeste 10% a.a.; parcela máx. = 30% × 10.000 = 3.000.
  // Pela renda: 3.000 / (1/360 + 0,007974) ≈ 279.020. Pelo imóvel: 80% × 300.000 = 240.000.
  // Vale o menor: 240.000 → entrada necessária 60.000 → faltam 10.000.
  const r = computeReverse({ grossIncome: 10000, downPayment: 50000, propertyValue: 300000 });
  assert.equal(r.annualRate, 10);
  assert.equal(r.subsidy, 0);
  near(r.maxInstallment, 3000, 0.01);
  near(r.maxFinanciableByIncome, 279020, 5);
  near(r.maxFinanciable, 240000, 0.01);
  near(r.requiredEntry, 60000, 0.01);
  near(r.missingEntry, 10000, 0.01);
  near(r.financedAmount, 240000, 0.01);
  near(r.firstInstallment, 2580.46, 0.5);
  // Parcela do cenário sem teto (250.000) ≈ 2.687,98 = 26,9% da renda → apertado (falta entrada)
  near(r.desiredInstallment, 2687.98, 0.5);
  assert.equal(r.verdict, "apertado");
});

test("MCMV renda baixa com subsídio: renda 2.900 / entrada 10.000 + FGTS 5.000 / imóvel 200.000", () => {
  // Subsídio estimado (curva corrigida) ≈ 10.995. Taxa Faixa 1 Nordeste cotista: 4,5% a.a.
  // Parcela máx. = 870. Pela renda: 870 / (1/360 + 0,003675) ≈ 134.830 (< 80% = 160.000).
  // Entrada necessária = 200.000 − 134.830 − 10.995 ≈ 54.175; tem 15.000 → faltam ≈ 39.175.
  const r = computeReverse({
    grossIncome: 2900,
    downPayment: 10000,
    fgtsAvailable: 5000,
    propertyValue: 200000,
  });
  assert.equal(r.band?.faixa, 1);
  assert.equal(r.withinCeiling, true);
  assert.equal(r.annualRate, 4.5);
  near(r.subsidy, 10995, 1);
  near(r.availableEntry, 15000, 0.01);
  near(r.maxFinanciable, 134830, 5);
  near(r.requiredEntry, 54175, 5);
  near(r.missingEntry, 39175, 5);
  // Sem respeitar o teto financiaria 174.005 → parcela ≈ 1.122,78 = 38,7% da renda
  near(r.desiredInstallment, 1122.78, 0.5);
  assert.ok(r.desiredInstallmentRatio > 0.35);
  assert.equal(r.verdict, "renda-nao-da");
  // Parcela exibida é sobre o financiável (134.830) ≈ parcela máxima de 870
  near(r.firstInstallment, 870, 1);
});

test("renda dá: renda 5.000 / entrada 70.000 / imóvel 250.000", () => {
  // Taxa Faixa 2 cotista 6,5% a.a.; sem subsídio (renda > 4.000).
  // Pela renda: 1.500 / (1/360 + 0,005262) ≈ 186.579; entrada necessária ≈ 63.421 < 70.000.
  const r = computeReverse({ grossIncome: 5000, downPayment: 70000, propertyValue: 250000 });
  assert.equal(r.subsidy, 0);
  near(r.requiredEntry, 63421, 5);
  assert.equal(r.missingEntry, 0);
  near(r.financedAmount, 180000, 0.01);
  near(r.firstInstallment, 1447.1, 0.5);
  assert.ok(r.firstInstallment <= r.maxInstallment);
  assert.equal(r.verdict, "renda-da");
});

test("subsídio zera acima de R$ 4.000 e fora do teto do imóvel", () => {
  const acima = computeReverse({ grossIncome: 4500, downPayment: 20000, propertyValue: 220000 });
  assert.equal(acima.subsidy, 0);
  const foraDoTeto = computeReverse({ grossIncome: 2900, downPayment: 20000, propertyValue: 300000 });
  assert.equal(foraDoTeto.withinCeiling, false); // teto Faixa 1 = 275.000
  assert.equal(foraDoTeto.subsidy, 0);
});

test("sem dados e entrada que cobre o imóvel", () => {
  assert.equal(
    computeReverse({ grossIncome: 0, downPayment: 0, propertyValue: 200000 }).verdict,
    "sem-dados",
  );
  const aVista = computeReverse({ grossIncome: 5000, downPayment: 250000, propertyValue: 250000 });
  assert.equal(aVista.financedAmount, 0);
  assert.equal(aVista.firstInstallment, 0);
  assert.equal(aVista.verdict, "renda-da");
});

test("coerência: entrada necessária + financiável + subsídio = valor do imóvel", () => {
  for (const input of [
    { grossIncome: 10000, downPayment: 50000, propertyValue: 300000 },
    { grossIncome: 2900, downPayment: 10000, fgtsAvailable: 5000, propertyValue: 200000 },
    { grossIncome: 5000, downPayment: 70000, propertyValue: 250000 },
    { grossIncome: 3500, downPayment: 20000, propertyValue: 220000 },
    { grossIncome: 15000, downPayment: 100000, propertyValue: 600000 },
  ]) {
    const r = computeReverse(input);
    near(r.requiredEntry + r.maxFinanciable + r.subsidy, input.propertyValue, 0.01);
    assert.ok(r.firstInstallment <= r.maxInstallment + 0.01);
  }
});
