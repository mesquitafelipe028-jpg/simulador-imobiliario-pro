/**
 * Testes das simulações salvas no aparelho (localStorage, sem login).
 * Rodar: node --test src/lib/saved-simulations.test.ts
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  SAVED_SIMULATIONS_KEY,
  deleteSavedSimulation,
  exportSavedSimulations,
  importSavedSimulations,
  listSavedSimulations,
  saveSimulation,
  simulationToCalculatorParams,
  type SimulationPayload,
  type SimulationStorage,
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

function memoryStorage(initial: Record<string, string> = {}): SimulationStorage {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

test("salvar e listar no aparelho, mais recente primeiro", () => {
  const storage = memoryStorage();
  const first = saveSimulation(payload, storage, new Date("2026-12-14T10:00:00Z"));
  const second = saveSimulation(
    { ...payload, clientName: "João" },
    storage,
    new Date("2026-12-14T11:00:00Z"),
  );
  const list = listSavedSimulations(storage);
  assert.equal(list.length, 2);
  assert.equal(list[0]?.id, second.id);
  assert.equal(list[1]?.id, first.id);
  assert.equal(list[1]?.financedAmount, 176570.29);
  assert.deepEqual(list[1]?.overrides, { 12: 1000 });
});

test("excluir remove só a escolhida", () => {
  const storage = memoryStorage();
  const a = saveSimulation(payload, storage);
  saveSimulation({ ...payload, clientName: "João" }, storage);
  const remaining = deleteSavedSimulation(a.id, storage);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0]?.clientName, "João");
  assert.equal(listSavedSimulations(storage).length, 1);
});

test("dados corrompidos não quebram: lista vazia ou itens inválidos fora", () => {
  assert.deepEqual(
    listSavedSimulations(memoryStorage({ [SAVED_SIMULATIONS_KEY]: "{quebrado" })),
    [],
  );
  assert.deepEqual(
    listSavedSimulations(memoryStorage({ [SAVED_SIMULATIONS_KEY]: '{"nao":"lista"}' })),
    [],
  );
  const mixed = memoryStorage({
    [SAVED_SIMULATIONS_KEY]: JSON.stringify([
      null,
      { financedAmount: 0 },
      { ...payload, id: "ok", createdAt: "2026-12-14T10:00:00Z" },
    ]),
  });
  const list = listSavedSimulations(mixed);
  assert.equal(list.length, 1);
  assert.equal(list[0]?.id, "ok");
  assert.deepEqual(listSavedSimulations(null), []);
});

test("exportar e importar em outro aparelho, sem duplicar", () => {
  const origem = memoryStorage();
  saveSimulation(payload, origem, new Date("2026-12-14T10:00:00Z"));
  const arquivo = exportSavedSimulations(origem);

  const destino = memoryStorage();
  assert.equal(importSavedSimulations(arquivo, destino), 1);
  assert.equal(listSavedSimulations(destino)[0]?.clientName, "Maria");
  // Importar o mesmo arquivo de novo não duplica.
  assert.equal(importSavedSimulations(arquivo, destino), 0);
  assert.equal(listSavedSimulations(destino).length, 1);
  assert.throws(() => importSavedSimulations('{"outra":"coisa"}', destino));
});

test("link de reabertura leva os parâmetros da calculadora", () => {
  const storage = memoryStorage();
  const sim = saveSimulation(payload, storage);
  const params = simulationToCalculatorParams(sim);
  assert.equal(params.get("imovel"), "240000");
  assert.equal(params.get("financiado"), "176570.29");
  assert.equal(params.get("sistema"), "PRICE");
  assert.equal(params.get("cliente"), "Maria");
});
