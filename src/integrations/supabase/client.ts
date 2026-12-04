/**
 * Cliente Supabase do Simulador — mesmo projeto do CRM.
 *
 * O Simulador usa o MESMO projeto Supabase do CRM (mesmas variáveis
 * VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY), então o login é a
 * mesma conta do CRM e as simulações salvas ficam na tabela `simulations`
 * desse projeto, com RLS por dono (user_id = auth.uid()).
 *
 * Diferente do CRM, aqui o cliente é opcional: enquanto as variáveis não
 * estiverem configuradas no Vercel do Simulador, o simulador continua
 * funcionando normalmente — só o salvamento na nuvem fica indisponível,
 * com um aviso na tela. Nenhum valor de URL/chave é colocado no código.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function isSupabaseConfigured(): boolean {
  if (typeof import.meta.env === "undefined") return false;
  const url = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
  const key = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined;
  return Boolean(url && key);
}

let _supabase: SupabaseClient | null | undefined;

/**
 * Retorna o cliente Supabase, ou null quando as variáveis de ambiente
 * ainda não foram configuradas. Só deve ser chamado no navegador
 * (efeitos e eventos), nunca durante a renderização no servidor.
 */
export function getSupabase(): SupabaseClient | null {
  if (_supabase !== undefined) return _supabase;
  if (typeof window === "undefined" || !isSupabaseConfigured()) {
    _supabase = null;
    return null;
  }
  const url = import.meta.env["VITE_SUPABASE_URL"] as string;
  const key = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string;
  _supabase = createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  });
  return _supabase;
}
