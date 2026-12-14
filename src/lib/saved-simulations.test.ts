/**
 * Testes do mapeamento simulação salva <-> tabela `simulations`.
 * Rodar: node --test src/lib/saved-simulations.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  payloadToRow,
  rowToSavedSimulation,
  simulationToCalculatorParams,
  type SimulationPayload,
} from "./saved-simulations.ts";

const payload: SimulationPayload = {
  clientName: "Maria",
  propertyValue: 240000,
  grossIncome: 3026.76,
  downPayment: 63429.71,
  financedAmount: 176570.29,
  annualRate: 4.5,
  months: 420,
  system: "PRICE",
  inputMode: "RATE",
  realInstallment: 0,
  firstInstallment: 908.03,
  totalInterest: 100000,
  totalPaid: 276570.29,
  monthsSaved: 0,
  manual: { enabled: true, amount: 500, everyMonths: 12, startMonth: 12, untilMonth: null },
  fgts: { enabled: false, amount: 0, everyMonths: 24, startMonth: 24, untilMonth: null },
  overrides: { 12: 1000 },
};

test("payload vira linha da tabela simulations", () => {
  const row = payloadToRow(payload);
  assert.equal(row["client_name"], "Maria");
  assert.equal(row["financed_amount"], 176570.29);
  assert.equal(row["system"], "PRICE");
  assert.equal(row["manual_enabled"], true);
  assert.deepEqual(row["overrides"], { 12: 1000 });
});

test("linha do banco volta como simulação salva (numeric como string)", () => {
  const sim = rowToSavedSimulation({
    ...payloadToRow(payload),
    id: "abc",
    created_at: "2026-12-14T12:00:00Z",
    updated_at: "2026-12-14T12:00:00Z",
    financed_amount: "176570.29",
    first_installment: "908.03",
  });
  assert.equal(sim.id, "abc");
  assert.equal(sim.financedAmount, 176570.29);
  assert.equal(sim.firstInstallment, 908.03);
  assert.equal(sim.manual.amount, 500);
  assert.deepEqual(sim.overrides, { 12: 1000 });
});

test("link de reabertura leva os parâmetros da calculadora", () => {
  const sim = rowToSavedSimulation({
    ...payloadToRow(payload),
    id: "abc",
    created_at: "",
    updated_at: "",
  });
  const params = simulationToCalculatorParams(sim);
  assert.equal(params.get("imovel"), "240000");
  assert.equal(params.get("financiado"), "176570.29");
  assert.equal(params.get("sistema"), "PRICE");
  assert.equal(params.get("cliente"), "Maria");
});
