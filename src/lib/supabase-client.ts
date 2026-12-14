import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Cliente Supabase do CabeNoBolso (mesmo projeto Lovable Cloud do CRM).
 * A calculadora é aberta sem login: este cliente só é usado para a
 * Área do corretor (entrar com Google/link mágico e simulações salvas).
 * A chave publishable é pública por design; a proteção é o RLS
 * owner-only da tabela `simulations`.
 */
const url = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
const publishableKey = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined;

export const supabaseConfigured = Boolean(url && publishableKey);

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!url || !publishableKey) return null;
  if (!client) {
    client = createClient(url, publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return client;
}
