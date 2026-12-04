/**
 * Simulações salvas na nuvem — tabela `simulations` no mesmo projeto
 * Supabase do CRM, com RLS por dono (user_id = auth.uid()).
 *
 * O que fica salvo: o nome do cliente e todos os parâmetros da simulação
 * (para carregar depois exatamente como estava), mais os resultados
 * principais (1ª parcela, juros, veredito MCMV) para mostrar na lista.
 * Os resultados são recalculados ao carregar — o que está guardado é
 * só um atalho para exibir na lista sem recalcular tudo.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ExtraConfig, System } from "@/lib/amortization";
import type { McmvVerdict } from "@/lib/mcmv";

export interface SimulationSnapshot {
  clientName: string;
  leadId: string | null;
  propertyValue: number;
  grossIncome: number;
  downPayment: number;
  financedAmount: number;
  annualRate: number;
  months: number;
  system: System;
  indexer: "NONE" | "TR";
  inputMode: "RATE" | "INSTALLMENT";
  realInstallment: number;
  firstInstallment: number;
  totalInterest: number;
  totalPaid: number;
  monthsSaved: number;
  mcmvEnabled: boolean;
  mcmvBand: string | null;
  mcmvSubsidy: number;
  mcmvVerdict: McmvVerdict | null;
  manual: ExtraConfig;
  fgts: ExtraConfig;
  overrides: Record<number, number>;
}

export interface SavedSimulation extends SimulationSnapshot {
  id: string;
  userId: string;
  createdAt: string;
  updatedAt: string;
}

type SimulationRow = {
  id: string;
  user_id: string;
  client_name: string;
  lead_id: string | null;
  property_value: number;
  gross_income: number;
  down_payment: number;
  financed_amount: number;
  annual_rate: number;
  months: number;
  system: string;
  indexer: string;
  input_mode: string;
  real_installment: number;
  first_installment: number;
  total_interest: number;
  total_paid: number;
  months_saved: number;
  mcmv_enabled: boolean;
  mcmv_band: string | null;
  mcmv_subsidy: number;
  mcmv_verdict: string | null;
  manual_amount: number;
  manual_enabled: boolean;
  manual_every_months: number;
  manual_start_month: number;
  manual_until_month: number | null;
  fgts_amount: number;
  fgts_enabled: boolean;
  fgts_every_months: number;
  fgts_start_month: number;
  fgts_until_month: number | null;
  overrides: Record<number, number>;
  created_at: string;
  updated_at: string;
};

export function rowToSaved(row: SimulationRow): SavedSimulation {
  return {
    id: row.id,
    userId: row.user_id,
    clientName: row.client_name,
    leadId: row.lead_id,
    propertyValue: Number(row.property_value) || 0,
    grossIncome: Number(row.gross_income) || 0,
    downPayment: Number(row.down_payment) || 0,
    financedAmount: Number(row.financed_amount) || 0,
    annualRate: Number(row.annual_rate) || 0,
    months: row.months,
    system: row.system === "PRICE" ? "PRICE" : "SAC",
    indexer: row.indexer === "TR" ? "TR" : "NONE",
    inputMode: row.input_mode === "INSTALLMENT" ? "INSTALLMENT" : "RATE",
    realInstallment: Number(row.real_installment) || 0,
    firstInstallment: Number(row.first_installment) || 0,
    totalInterest: Number(row.total_interest) || 0,
    totalPaid: Number(row.total_paid) || 0,
    monthsSaved: row.months_saved,
    mcmvEnabled: row.mcmv_enabled,
    mcmvBand: row.mcmv_band,
    mcmvSubsidy: Number(row.mcmv_subsidy) || 0,
    mcmvVerdict: (row.mcmv_verdict as McmvVerdict | null) ?? null,
    manual: {
      enabled: row.manual_enabled,
      amount: Number(row.manual_amount) || 0,
      everyMonths: row.manual_every_months,
      startMonth: row.manual_start_month,
      untilMonth: row.manual_until_month,
    },
    fgts: {
      enabled: row.fgts_enabled,
      amount: Number(row.fgts_amount) || 0,
      everyMonths: row.fgts_every_months,
      startMonth: row.fgts_start_month,
      untilMonth: row.fgts_until_month,
    },
    overrides: (row.overrides ?? {}) as Record<number, number>,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function snapshotToRow(
  snapshot: SimulationSnapshot,
): Omit<SimulationRow, "id" | "user_id" | "created_at" | "updated_at"> {
  return {
    client_name: snapshot.clientName,
    lead_id: snapshot.leadId,
    property_value: snapshot.propertyValue,
    gross_income: snapshot.grossIncome,
    down_payment: snapshot.downPayment,
    financed_amount: snapshot.financedAmount,
    annual_rate: snapshot.annualRate,
    months: snapshot.months,
    system: snapshot.system,
    indexer: snapshot.indexer,
    input_mode: snapshot.inputMode,
    real_installment: snapshot.realInstallment,
    first_installment: snapshot.firstInstallment,
    total_interest: snapshot.totalInterest,
    total_paid: snapshot.totalPaid,
    months_saved: snapshot.monthsSaved,
    mcmv_enabled: snapshot.mcmvEnabled,
    mcmv_band: snapshot.mcmvBand,
    mcmv_subsidy: snapshot.mcmvSubsidy,
    mcmv_verdict: snapshot.mcmvVerdict,
    manual_amount: snapshot.manual.amount,
    manual_enabled: snapshot.manual.enabled,
    manual_every_months: snapshot.manual.everyMonths,
    manual_start_month: snapshot.manual.startMonth,
    manual_until_month: snapshot.manual.untilMonth,
    fgts_amount: snapshot.fgts.amount,
    fgts_enabled: snapshot.fgts.enabled,
    fgts_every_months: snapshot.fgts.everyMonths,
    fgts_start_month: snapshot.fgts.startMonth,
    fgts_until_month: snapshot.fgts.untilMonth,
    overrides: snapshot.overrides,
  };
}

export const SIMULATIONS_TABLE_MISSING =
  "Tabela de simulações ainda não criada no Supabase. Rode o SQL de supabase/migrations/0001_create_simulations.sql no SQL Editor do projeto do CRM e tente de novo.";

function isTableMissing(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  // PostgREST: 42P01 (tabela inexistente) vira PGRST205 quando o schema
  // cache não conhece a tabela.
  return error.code === "PGRST205" || error.code === "42P01";
}

export async function listSimulations(
  supabase: SupabaseClient,
  search: string,
): Promise<{ data: SavedSimulation[] | null; error: string | null }> {
  let query = supabase.from("simulations").select("*").order("created_at", { ascending: false });
  const term = search.trim();
  if (term) query = query.ilike("client_name", `%${term}%`);
  const { data, error } = await query;
  if (error) {
    return {
      data: null,
      error: isTableMissing(error) ? SIMULATIONS_TABLE_MISSING : error.message,
    };
  }
  return { data: (data as SimulationRow[]).map(rowToSaved), error: null };
}

export async function saveSimulation(
  supabase: SupabaseClient,
  snapshot: SimulationSnapshot,
  existingId?: string | null,
): Promise<{ data: SavedSimulation | null; error: string | null }> {
  const row = snapshotToRow(snapshot);
  if (existingId) {
    const { data, error } = await supabase
      .from("simulations")
      .update(row)
      .eq("id", existingId)
      .select("*")
      .single();
    if (error) {
      return {
        data: null,
        error: isTableMissing(error) ? SIMULATIONS_TABLE_MISSING : error.message,
      };
    }
    return { data: rowToSaved(data as SimulationRow), error: null };
  }
  const { data, error } = await supabase.from("simulations").insert(row).select("*").single();
  if (error) {
    return {
      data: null,
      error: isTableMissing(error) ? SIMULATIONS_TABLE_MISSING : error.message,
    };
  }
  return { data: rowToSaved(data as SimulationRow), error: null };
}

export async function deleteSimulation(
  supabase: SupabaseClient,
  id: string,
): Promise<{ error: string | null }> {
  const { error } = await supabase.from("simulations").delete().eq("id", id);
  if (error) {
    return { error: isTableMissing(error) ? SIMULATIONS_TABLE_MISSING : error.message };
  }
  return { error: null };
}
