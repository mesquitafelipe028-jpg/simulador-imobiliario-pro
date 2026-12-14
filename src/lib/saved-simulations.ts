import type { ExtraConfig, System } from "./amortization.ts";

/**
 * Simulações salvas NO APARELHO (localStorage do navegador), sem conta e
 * sem login — decisão do Felipe em 14/12/2026. Ficam só neste
 * aparelho/navegador: trocar de celular ou limpar o navegador apaga.
 * Exportar/importar em JSON permite levar para outro aparelho.
 */
export interface SimulationPayload {
  clientName: string;
  propertyValue: number;
  grossIncome: number;
  downPayment: number;
  financedAmount: number;
  annualRate: number;
  months: number;
  system: System;
  inputMode: "RATE" | "INSTALLMENT";
  realInstallment: number;
  firstInstallment: number;
  totalInterest: number;
  totalPaid: number;
  monthsSaved: number;
  manual: ExtraConfig;
  fgts: ExtraConfig;
  overrides: Record<number, number>;
}

export interface SavedSimulation extends SimulationPayload {
  id: string;
  createdAt: string;
  updatedAt: string;
}

/** Subconjunto do Storage do navegador — injetável para testes. */
export interface SimulationStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const SAVED_SIMULATIONS_KEY = "cabenobolso:simulacoes-salvas";

function defaultStorage(): SimulationStorage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

const num = (v: unknown) => {
  const n = typeof v === "number" ? v : Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

function normalizeExtra(raw: unknown, fallbackEvery: number): ExtraConfig {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    enabled: Boolean(r["enabled"]),
    amount: num(r["amount"]),
    everyMonths: Math.round(num(r["everyMonths"])) || fallbackEvery,
    startMonth: Math.round(num(r["startMonth"])) || fallbackEvery,
    untilMonth: r["untilMonth"] == null ? null : Math.round(num(r["untilMonth"])),
  };
}

/**
 * Valida/normaliza um item lido do storage ou de arquivo importado.
 * Retorna null para item corrompido/sem sentido — nunca quebra a lista.
 */
export function normalizeSavedSimulation(raw: unknown): SavedSimulation | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const financedAmount = num(r["financedAmount"]);
  if (financedAmount <= 0) return null;
  const overridesRaw = (r["overrides"] ?? {}) as Record<string, unknown>;
  const overrides: Record<number, number> = {};
  if (overridesRaw && typeof overridesRaw === "object") {
    for (const [month, value] of Object.entries(overridesRaw)) {
      const v = num(value);
      if (v > 0 && Number.isFinite(Number(month))) overrides[Number(month)] = v;
    }
  }
  const createdAt = typeof r["createdAt"] === "string" ? r["createdAt"] : "";
  return {
    id: typeof r["id"] === "string" && r["id"] ? r["id"] : newId(),
    createdAt,
    updatedAt: typeof r["updatedAt"] === "string" ? r["updatedAt"] : createdAt,
    clientName: typeof r["clientName"] === "string" ? r["clientName"] : "",
    propertyValue: num(r["propertyValue"]),
    grossIncome: num(r["grossIncome"]),
    downPayment: num(r["downPayment"]),
    financedAmount,
    annualRate: num(r["annualRate"]),
    months: Math.round(num(r["months"])) || 360,
    system: r["system"] === "PRICE" ? "PRICE" : "SAC",
    inputMode: r["inputMode"] === "INSTALLMENT" ? "INSTALLMENT" : "RATE",
    realInstallment: num(r["realInstallment"]),
    firstInstallment: num(r["firstInstallment"]),
    totalInterest: num(r["totalInterest"]),
    totalPaid: num(r["totalPaid"]),
    monthsSaved: Math.round(num(r["monthsSaved"])),
    manual: normalizeExtra(r["manual"], 12),
    fgts: normalizeExtra(r["fgts"], 24),
    overrides,
  };
}

function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `sim-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

/** Lê a lista salva; JSON corrompido ou storage indisponível vira lista vazia. */
export function listSavedSimulations(
  storage: SimulationStorage | null = defaultStorage(),
): SavedSimulation[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(SAVED_SIMULATIONS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeSavedSimulation)
      .filter((s): s is SavedSimulation => s !== null)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

function persist(simulations: SavedSimulation[], storage: SimulationStorage | null): void {
  if (!storage) throw new Error("Armazenamento do navegador indisponível.");
  storage.setItem(SAVED_SIMULATIONS_KEY, JSON.stringify(simulations));
}

/** Salva direto no aparelho e devolve a simulação salva (mais recente primeiro). */
export function saveSimulation(
  payload: SimulationPayload,
  storage: SimulationStorage | null = defaultStorage(),
  now: Date = new Date(),
): SavedSimulation {
  const saved: SavedSimulation = {
    ...payload,
    id: newId(),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
  persist([saved, ...listSavedSimulations(storage)], storage);
  return saved;
}

export function deleteSavedSimulation(
  id: string,
  storage: SimulationStorage | null = defaultStorage(),
): SavedSimulation[] {
  const remaining = listSavedSimulations(storage).filter((s) => s.id !== id);
  persist(remaining, storage);
  return remaining;
}

/** Exporta as simulações salvas como JSON (para levar a outro aparelho). */
export function exportSavedSimulations(
  storage: SimulationStorage | null = defaultStorage(),
): string {
  return JSON.stringify(
    { app: "CabeNoBolso", tipo: "simulacoes-salvas", simulacoes: listSavedSimulations(storage) },
    null,
    2,
  );
}

/**
 * Importa JSON exportado (ou lista pura), somando às existentes sem duplicar
 * ids já presentes. Retorna quantas entraram. Arquivo inválido lança erro.
 */
export function importSavedSimulations(
  text: string,
  storage: SimulationStorage | null = defaultStorage(),
): number {
  const parsed: unknown = JSON.parse(text);
  const items = Array.isArray(parsed)
    ? parsed
    : ((parsed as Record<string, unknown> | null)?.["simulacoes"] ?? null);
  if (!Array.isArray(items)) throw new Error("Arquivo não reconhecido.");
  const existing = listSavedSimulations(storage);
  const knownIds = new Set(existing.map((s) => s.id));
  const incoming = items
    .map(normalizeSavedSimulation)
    .filter((s): s is SavedSimulation => s !== null && !knownIds.has(s.id));
  if (incoming.length > 0) {
    persist(
      [...incoming, ...existing].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      storage,
    );
  }
  return incoming.length;
}

/** Link para reabrir a simulação na calculadora (mesmos parâmetros do WhatsApp). */
export function simulationToCalculatorParams(sim: SavedSimulation): URLSearchParams {
  const params = new URLSearchParams({
    imovel: String(sim.propertyValue),
    financiado: String(sim.financedAmount),
    taxa: String(sim.annualRate),
    prazo: String(sim.months),
    sistema: sim.system,
  });
  if (sim.clientName) params.set("cliente", sim.clientName);
  return params;
}
