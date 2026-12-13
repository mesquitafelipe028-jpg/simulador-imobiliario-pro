/**
 * Testes do Modo MCMV — prestação própria, teto antes do subsídio,
 * cotista não presumido. Rodar: node --test src/lib/mcmv.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeMcmv, estimateSubsidyDetail, mcmvRateNorthEast } from "./mcmv.ts";

const near = (actual: number, expected: number, tol = 1) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${actual} deveria ser ~${expected}`);

test("taxa Nordeste: cotista só com resposta afirmativa", () => {
  assert.equal(mcmvRateNorthEast(3500), 5.25); // padrão: sem presumir
  assert.equal(mcmvRateNorthEast(3500, null), 5.25);
  assert.equal(mcmvRateNorthEast(3500, false), 5.25);
  assert.equal(mcmvRateNorthEast(3500, true), 4.75);
  assert.equal(mcmvRateNorthEast(15000, true), null); // fora do MCMV
});

test("teto do imóvel validado antes do subsídio", () => {
  // Faixa 1 (renda 2.900), teto 275.000: imóvel de 300.000 não recebe subsídio.
  const fora = computeMcmv({ grossIncome: 2900, propertyValue: 300000, downPayment: 20000 });
  assert.equal(fora.withinCeiling, false);
  assert.equal(fora.subsidy, 0);
  assert.equal(fora.verdict, "fora-do-teto");
  near(fora.financedAmount, 280000, 0.01); // sem abater subsídio inexistente

  const dentro = computeMcmv({ grossIncome: 2900, propertyValue: 200000, downPayment: 10000 });
  assert.equal(dentro.withinCeiling, true);
  near(dentro.subsidy, 10995, 1);
  assert.equal(dentro.subsidyKind, "estimado");
});

test("prestação própria: taxa da faixa, SAC/PRICE, sem depender da simulação principal", () => {
  const sac = computeMcmv({
    grossIncome: 3500,
    propertyValue: 180000,
    downPayment: 20000,
    fgtsContributor: true,
    system: "SAC",
    months: 360,
  });
  assert.equal(sac.annualRate, 4.75);
  near(sac.financedAmount, 180000 - 20000 - 2647, 1);
  // 1ª prestação SAC = financiado/360 + juros do 1º mês a 4,75% a.a.
  const expected = sac.financedAmount / 360 + sac.financedAmount * (Math.pow(1.0475, 1 / 12) - 1);
  near(sac.installment.total, expected, 0.5);
  assert.ok(sac.installment.unknownComponents.length > 0); // sem seguros informados

  const price = computeMcmv({
    grossIncome: 3500,
    propertyValue: 180000,
    downPayment: 20000,
    fgtsContributor: true,
    system: "PRICE",
    months: 360,
  });
  assert.ok(price.installment.total < sac.installment.total);
});

test("entrada separada: dinheiro, FGTS e parcelada com a construtora", () => {
  const r = computeMcmv({
    grossIncome: 5000,
    propertyValue: 250000,
    downPayment: 30000,
    fgtsAvailable: 10000,
    builderInstallmentEntry: 20000,
  });
  assert.equal(r.cashEntry, 40000);
  assert.equal(r.builderInstallmentEntry, 20000);
  assert.equal(r.totalEntry, 60000); // sem subsídio (renda 5.000)
  near(r.financedAmount, 190000, 0.01);
  // Em mãos: entrada em dinheiro+FGTS + ITBI/registro estimado (4%).
  near(r.cashNeeded, 40000 + 10000, 0.01);
});

test("subsídio oficial informado substitui a estimativa dentro do teto", () => {
  const r = estimateSubsidyDetail({
    grossIncome: 3500,
    propertyValue: 180000,
    officialSubsidy: 15000,
  });
  assert.equal(r.amount, 15000);
  assert.equal(r.kind, "informado");
  // Fora do teto, nem o informado é aplicado sem validação do teto.
  const fora = estimateSubsidyDetail({
    grossIncome: 2900,
    propertyValue: 300000,
    officialSubsidy: 15000,
  });
  assert.equal(fora.amount, 0);
});

test("faixas de renda e vereditos", () => {
  assert.equal(
    computeMcmv({ grossIncome: 2500, propertyValue: 180000, downPayment: 10000 }).band?.faixa,
    1,
  );
  assert.equal(
    computeMcmv({ grossIncome: 4500, propertyValue: 220000, downPayment: 20000 }).band?.faixa,
    2,
  );
  assert.equal(
    computeMcmv({ grossIncome: 7000, propertyValue: 350000, downPayment: 50000 }).band?.faixa,
    3,
  );
  assert.equal(
    computeMcmv({ grossIncome: 12000, propertyValue: 500000, downPayment: 100000 }).band?.faixa,
    4,
  );
  const fora = computeMcmv({ grossIncome: 15000, propertyValue: 500000, downPayment: 100000 });
  assert.equal(fora.band, null);
  assert.equal(fora.verdict, "sem-dados");
});
