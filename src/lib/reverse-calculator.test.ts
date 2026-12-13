/**
 * Testes da calculadora reversa — valores conferidos à mão.
 * Rodar: node --test src/lib/reverse-calculator.test.ts
 *
 * Pós-auditoria 13/12/2026: sem cota fixa de 80% (cota só com regra
 * calibrada ou valor oficial informado) e sem presumir cotista FGTS
 * (taxa sem desconto quando não informado).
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

test("sem cota calibrada/informada, nenhum teto pelo imóvel é afirmado", () => {
  // Renda 10.000 (Faixa 4, taxa 10%): pela renda ≈ 279.020. Antes a cota
  // fixa de 80% cortava para 240.000 sem fonte — isso não acontece mais.
  const r = computeReverse({ grossIncome: 10000, downPayment: 50000, propertyValue: 300000 });
  assert.equal(r.annualRate, 10);
  assert.equal(r.maxFinanciableByProperty, null);
  assert.equal(r.loanToValueApplied, null);
  near(r.maxFinanciableByIncome, 279020, 5);
  near(r.maxFinanciable, 279020, 5);
  // Financia o que falta (250.000), parcela ≈ 2.687,98 ≤ 30% da renda.
  near(r.financedAmount, 250000, 0.01);
  near(r.firstInstallment, 2687.98, 0.5);
  assert.equal(r.missingEntry, 0);
  assert.equal(r.verdict, "renda-da");
  assert.ok(r.warnings.some((w) => w.includes("Cota máxima")));
});

test("cota oficial informada aplica o teto pelo imóvel", () => {
  const r = computeReverse({
    grossIncome: 10000,
    downPayment: 50000,
    propertyValue: 300000,
    officialLoanToValuePct: 80,
  });
  assert.equal(r.loanToValueSource, "informada");
  near(r.maxFinanciableByProperty ?? 0, 240000, 0.01);
  near(r.maxFinanciable, 240000, 0.01);
  near(r.requiredEntry, 60000, 0.01);
  near(r.missingEntry, 10000, 0.01);
  assert.equal(r.verdict, "apertado");
});

test("cotista FGTS não é presumido: sem resposta, taxa sem desconto + aviso", () => {
  // Renda 2.900: tabela Nordeste 5,0% sem desconto; 4,5% só se cotista.
  const semResposta = computeReverse({
    grossIncome: 2900,
    downPayment: 10000,
    fgtsAvailable: 5000,
    propertyValue: 200000,
  });
  assert.equal(semResposta.annualRate, 5.0);
  assert.equal(semResposta.annualRateIfContributor, 4.5);
  assert.ok(semResposta.warnings.some((w) => w.includes("3 anos")));
  near(semResposta.subsidy, 10995, 1);
  near(semResposta.maxFinanciableByIncome, 126972, 5);
  near(semResposta.requiredEntry, 62033, 5);
  near(semResposta.missingEntry, 47033, 5);
  assert.equal(semResposta.verdict, "renda-nao-da");

  const cotista = computeReverse({
    grossIncome: 2900,
    downPayment: 10000,
    fgtsAvailable: 5000,
    propertyValue: 200000,
    fgtsContributor: true,
  });
  assert.equal(cotista.annualRate, 4.5);
  near(cotista.maxFinanciableByIncome, 134830, 5);

  const naoCotista = computeReverse({
    grossIncome: 2900,
    downPayment: 10000,
    fgtsAvailable: 5000,
    propertyValue: 200000,
    fgtsContributor: false,
  });
  assert.equal(naoCotista.annualRate, 5.0);
  assert.equal(naoCotista.annualRateIfContributor, null);
});

test("PRICE: parcela fixa menor que a 1ª do SAC e maior capacidade de renda", () => {
  const sac = computeReverse({ grossIncome: 5000, downPayment: 70000, propertyValue: 250000 });
  const price = computeReverse({
    grossIncome: 5000,
    downPayment: 70000,
    propertyValue: 250000,
    system: "PRICE",
  });
  assert.equal(sac.annualRate, 7); // Faixa 2 sem desconto de cotista
  assert.ok(price.maxFinanciableByIncome > sac.maxFinanciableByIncome);
  near(price.financedAmount, 180000, 0.01);
  near(price.firstInstallment, 1171.66, 1);
  assert.equal(price.verdict, "renda-da");
});

test("entrada parcelada com a construtora separada do dinheiro em mãos", () => {
  // Renda 5.000/entrada 70.000/imóvel 250.000: faltam ~2.105 no total.
  const semParcelada = computeReverse({
    grossIncome: 5000,
    downPayment: 70000,
    propertyValue: 250000,
  });
  near(semParcelada.missingEntry, 2105, 5);
  near(semParcelada.missingCashEntry, 2105, 5);

  const comParcelada = computeReverse({
    grossIncome: 5000,
    downPayment: 70000,
    builderInstallmentEntry: 10000,
    propertyValue: 250000,
  });
  assert.equal(comParcelada.missingEntry, 0);
  near(comParcelada.missingCashEntry, 2105, 5); // em mãos continua faltando
  assert.equal(comParcelada.cashEntry, 70000);
  assert.equal(comParcelada.availableEntry, 80000);
  assert.equal(comParcelada.verdict, "renda-da");
});

test("seguros/tarifa informados entram na prestação e reduzem a capacidade", () => {
  const charges = { mipMonthly: 80, dfiMonthly: 30, adminFeeMonthly: 25, trMonthlyRate: 0 };
  const r = computeReverse({
    grossIncome: 5000,
    downPayment: 70000,
    propertyValue: 250000,
    charges,
  });
  // Componentes separados na decomposição.
  assert.equal(r.installment.mip, 80);
  assert.equal(r.installment.dfi, 30);
  assert.equal(r.installment.adminFee, 25);
  assert.deepEqual(r.installment.unknownComponents, []);
  // Capacidade: (1.500 − 135) / fator < capacidade sem seguros.
  const semSeguros = computeReverse({
    grossIncome: 5000,
    downPayment: 70000,
    propertyValue: 250000,
  });
  assert.ok(r.maxFinanciableByIncome < semSeguros.maxFinanciableByIncome);
  near(r.firstInstallment, r.maxInstallment, 1);
});

test("idade: limite idade+prazo configurável limita o prazo; sem calibração, avisa", () => {
  const semCalibracao = computeReverse({
    grossIncome: 5000,
    downPayment: 70000,
    propertyValue: 250000,
    oldestBuyerAge: 55,
  });
  assert.equal(semCalibracao.months, 360);
  assert.ok(semCalibracao.warnings.some((w) => w.includes("idade + prazo")));

  const comLimite = computeReverse({
    grossIncome: 5000,
    downPayment: 70000,
    propertyValue: 250000,
    oldestBuyerAge: 55,
    parameters: { maxAgePlusTermYears: 80 },
  });
  assert.equal(comLimite.months, 300); // (80 − 55) × 12
});

test("subsídio zera acima de R$ 4.000 e fora do teto do imóvel (teto validado antes)", () => {
  const acima = computeReverse({ grossIncome: 4500, downPayment: 20000, propertyValue: 220000 });
  assert.equal(acima.subsidy, 0);
  const foraDoTeto = computeReverse({
    grossIncome: 2900,
    downPayment: 20000,
    propertyValue: 300000,
  });
  assert.equal(foraDoTeto.withinCeiling, false); // teto Faixa 1 = 275.000
  assert.equal(foraDoTeto.subsidy, 0);
});

test("caso de divergência reportado (renda 3.500/entrada 20.000/imóvel 180.000) não repete a saída antiga", () => {
  // Saída antiga rejeitada: financiável 144.000 (80%), parcela 957,95,
  // faltavam 13.353, com cotista presumido (4,75%).
  const r = computeReverse({
    grossIncome: 3500,
    downPayment: 20000,
    fgtsAvailable: 0,
    propertyValue: 180000,
  });
  assert.equal(r.annualRate, 5.25); // sem presumir cotista
  assert.equal(r.maxFinanciableByProperty, null); // sem cota afirmada
  near(r.subsidy, 2647, 1);
  near(r.maxFinanciableByIncome, 148917, 5);
  near(r.missingEntry, 8436, 5);
  assert.ok(r.warnings.length >= 2); // cota pendente + seguros/TR + cotista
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

test("coerência: entrada necessária + financiável + subsídio = valor do imóvel (quando há falta)", () => {
  for (const input of [
    { grossIncome: 2900, downPayment: 10000, fgtsAvailable: 5000, propertyValue: 200000 },
    { grossIncome: 5000, downPayment: 70000, propertyValue: 250000 },
    { grossIncome: 3500, downPayment: 20000, propertyValue: 220000 },
  ]) {
    const r = computeReverse(input);
    near(r.requiredEntry + r.maxFinanciable + r.subsidy, input.propertyValue, 0.01);
    assert.ok(r.firstInstallment <= r.maxInstallment + 0.01);
  }
});
