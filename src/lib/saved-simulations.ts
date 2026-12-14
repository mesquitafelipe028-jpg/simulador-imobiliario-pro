import type { SupabaseClient } from "@supabase/supabase-js";
import type { ExtraConfig, System } from "./amortization.ts";

/**
 * Simulações salvas na Área do corretor — tabela `simulations` já existente
 * no Supabase do CRM (RLS owner-only: cada corretor só vê as próprias).
 * Schema conferido em 14/12/2026; nenhuma coluna nova é necessária.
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

type Row = Record<string, unknown>;

const num = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0)) || 0;

export function payloadToRow(p: SimulationPayload): Row {
  return {
    client_name: p.clientName,
    property_value: p.propertyValue,
    gross_income: p.grossIncome,
    down_payment: p.downPayment,
    financed_amount: p.financedAmount,
    annual_rate: p.annualRate,
    months: p.months,
    system: p.system,
    input_mode: p.inputMode,
    real_installment: p.realInstallment,
    first_installment: p.firstInstallment,
    total_interest: p.totalInterest,
    total_paid: p.totalPaid,
    months_saved: p.monthsSaved,
    manual_amount: p.manual.amount,
    manual_enabled: p.manual.enabled,
    manual_every_months: p.manual.everyMonths,
    manual_start_month: p.manual.startMonth,
    manual_until_month: p.manual.untilMonth,
    fgts_amount: p.fgts.amount,
    fgts_enabled: p.fgts.enabled,
    fgts_every_months: p.fgts.everyMonths,
    fgts_start_month: p.fgts.startMonth,
    fgts_until_month: p.fgts.untilMonth,
    overrides: p.overrides,
  };
}

export function rowToSavedSimulation(row: Row): SavedSimulation {
  const overridesRaw = (row["overrides"] ?? {}) as Record<string, unknown>;
  const overrides: Record<number, number> = {};
  for (const [month, value] of Object.entries(overridesRaw)) {
    const v = num(value);
    if (v > 0) overrides[Number(month)] = v;
  }
  return {
    id: String(row["id"]),
    createdAt: String(row["created_at"] ?? ""),
    updatedAt: String(row["updated_at"] ?? ""),
    clientName: String(row["client_name"] ?? ""),
    propertyValue: num(row["property_value"]),
    grossIncome: num(row["gross_income"]),
    downPayment: num(row["down_payment"]),
    financedAmount: num(row["financed_amount"]),
    annualRate: num(row["annual_rate"]),
    months: Math.round(num(row["months"])) || 360,
    system: row["system"] === "PRICE" ? "PRICE" : "SAC",
    inputMode: row["input_mode"] === "INSTALLMENT" ? "INSTALLMENT" : "RATE",
    realInstallment: num(row["real_installment"]),
    firstInstallment: num(row["first_installment"]),
    totalInterest: num(row["total_interest"]),
    totalPaid: num(row["total_paid"]),
    monthsSaved: Math.round(num(row["months_saved"])),
    manual: {
      enabled: Boolean(row["manual_enabled"]),
      amount: num(row["manual_amount"]),
      everyMonths: Math.round(num(row["manual_every_months"])) || 12,
      startMonth: Math.round(num(row["manual_start_month"])) || 12,
      untilMonth:
        row["manual_until_month"] == null ? null : Math.round(num(row["manual_until_month"])),
    },
    fgts: {
      enabled: Boolean(row["fgts_enabled"]),
      amount: num(row["fgts_amount"]),
      everyMonths: Math.round(num(row["fgts_every_months"])) || 24,
      startMonth: Math.round(num(row["fgts_start_month"])) || 24,
      untilMonth: row["fgts_until_month"] == null ? null : Math.round(num(row["fgts_until_month"])),
    },
    overrides,
  };
}

export async function listSavedSimulations(supabase: SupabaseClient): Promise<SavedSimulation[]> {
  const { data, error } = await supabase
    .from("simulations")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => rowToSavedSimulation(row as Row));
}

export async function saveSimulation(
  supabase: SupabaseClient,
  payload: SimulationPayload,
): Promise<void> {
  const { error } = await supabase.from("simulations").insert(payloadToRow(payload));
  if (error) throw error;
}

export async function deleteSavedSimulation(supabase: SupabaseClient, id: string): Promise<void> {
  const { error } = await supabase.from("simulations").delete().eq("id", id);
  if (error) throw error;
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

/**
 * Salvamento pendente: quem clica "Salvar simulação" deslogado não perde os
 * dados — o payload fica no navegador e é salvo assim que o login conclui
 * (Google ou link mágico redirecionam de volta para a calculadora).
 */
const PENDING_KEY = "cabenobolso:pending-simulation";

export function stashPendingSimulation(payload: SimulationPayload): void {
  try {
    window.localStorage.setItem(PENDING_KEY, JSON.stringify(payload));
  } catch {
    // Sem storage disponível, o usuário salva de novo após entrar.
  }
}

export function takePendingSimulation(): SimulationPayload | null {
  try {
    const raw = window.localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    window.localStorage.removeItem(PENDING_KEY);
    const parsed = JSON.parse(raw) as SimulationPayload;
    if (!parsed || typeof parsed.financedAmount !== "number" || parsed.financedAmount <= 0) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
