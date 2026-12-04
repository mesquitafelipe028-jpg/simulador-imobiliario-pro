/**
 * Simulações salvas na nuvem — mesmo Supabase e mesma conta do CRM.
 *
 * - Sem as variáveis do Supabase no Vercel: mostra o aviso de configuração
 *   e o simulador continua funcionando sem salvar.
 * - Com as variáveis e sem login: formulário de entrada com o mesmo
 *   e-mail e senha do CRM.
 * - Logado: botão "Salvar simulação" (usa o nome do cliente do topo da
 *   página), busca por nome e lista com carregar/excluir. Só o dono vê
 *   as próprias simulações (RLS por user_id).
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Cloud, CloudOff, LogOut, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getSupabase, isSupabaseConfigured } from "@/integrations/supabase/client";
import {
  deleteSimulation,
  listSimulations,
  saveSimulation,
  type SavedSimulation,
  type SimulationSnapshot,
} from "@/lib/saved-simulations";
import { brl } from "@/lib/amortization";
import { MCMV_VERDICT_LABEL } from "@/lib/mcmv";

interface SavedSimulationsPanelProps {
  /** Snapshot da simulação atual; null quando a simulação está inválida. */
  snapshot: SimulationSnapshot | null;
  /** Id da simulação carregada (para "salvar alterações" atualizar a mesma). */
  editingId: string | null;
  onSaved: (id: string) => void;
  onLoad: (simulation: SavedSimulation) => void;
  onEditingChange: (id: string | null) => void;
}

export function SavedSimulationsPanel({
  snapshot,
  editingId,
  onSaved,
  onLoad,
  onEditingChange,
}: SavedSimulationsPanelProps) {
  const configured = isSupabaseConfigured();
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authPending, setAuthPending] = useState(false);
  const [search, setSearch] = useState("");
  const [items, setItems] = useState<SavedSimulation[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!configured) return;
    const supabase = getSupabase();
    if (!supabase) return;
    let active = true;
    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setUserEmail(data.session?.user.email ?? null);
        setAuthChecked(true);
      })
      .catch(() => {
        if (active) setAuthChecked(true);
      });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUserEmail(session?.user.email ?? null);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [configured]);

  const refresh = useCallback(async (term: string) => {
    const supabase = getSupabase();
    if (!supabase) return;
    setLoading(true);
    setError(null);
    const { data, error: listError } = await listSimulations(supabase, term);
    setLoading(false);
    if (listError) {
      setError(listError);
      return;
    }
    setItems(data ?? []);
  }, []);

  useEffect(() => {
    if (!userEmail) return;
    const timer = window.setTimeout(() => void refresh(search), 300);
    return () => window.clearTimeout(timer);
  }, [userEmail, search, refresh]);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    const supabase = getSupabase();
    if (!supabase || authPending) return;
    setAuthPending(true);
    setError(null);
    const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
    setAuthPending(false);
    if (authError) {
      setError("Não foi possível entrar. Verifique o e-mail e a senha da conta do CRM.");
      return;
    }
    setPassword("");
  }

  async function handleSignOut() {
    const supabase = getSupabase();
    if (!supabase) return;
    await supabase.auth.signOut();
    setItems([]);
    onEditingChange(null);
  }

  async function handleSave() {
    const supabase = getSupabase();
    if (!supabase || !snapshot || saving) return;
    if (!snapshot.clientName.trim()) {
      setError("Preencha o nome do cliente no topo da página antes de salvar.");
      return;
    }
    setSaving(true);
    setError(null);
    setMessage(null);
    const { data, error: saveError } = await saveSimulation(supabase, snapshot, editingId);
    setSaving(false);
    if (saveError || !data) {
      setError(saveError ?? "Não foi possível salvar a simulação.");
      return;
    }
    onSaved(data.id);
    setMessage(
      editingId
        ? `Simulação de ${data.clientName} atualizada.`
        : `Simulação de ${data.clientName} salva na nuvem.`,
    );
    await refresh(search);
  }

  async function handleDelete(id: string) {
    const supabase = getSupabase();
    if (!supabase) return;
    setDeletingId(id);
    setError(null);
    const { error: deleteError } = await deleteSimulation(supabase, id);
    setDeletingId(null);
    setConfirmDeleteId(null);
    if (deleteError) {
      setError(deleteError);
      return;
    }
    if (editingId === id) onEditingChange(null);
    await refresh(search);
  }

  if (!configured) {
    return (
      <section className="card-elevated flex items-start gap-3 p-4">
        <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div className="text-xs leading-relaxed text-muted-foreground">
          <p className="font-display text-sm font-semibold text-foreground">
            Simulações salvas na nuvem — aguardando configuração
          </p>
          <p className="mt-1">
            Para salvar simulações com o nome do cliente e abrir de qualquer aparelho, falta
            configurar as variáveis do Supabase no Vercel do Simulador (as mesmas do CRM). O
            simulador continua funcionando normalmente sem elas.
          </p>
        </div>
      </section>
    );
  }

  if (!authChecked) return null;

  if (!userEmail) {
    return (
      <section className="card-elevated p-5">
        <div className="flex items-start gap-3">
          <Cloud className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <h2 className="font-display text-sm font-semibold text-foreground">
              Simulações salvas na nuvem
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Entre com a mesma conta do CRM para salvar simulações com o nome do cliente e abrir de
              qualquer aparelho.
            </p>
          </div>
        </div>
        <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={(e) => void handleLogin(e)}>
          <div className="min-w-52 flex-1 space-y-1.5">
            <Label htmlFor="saved-sim-email">E-mail</Label>
            <Input
              id="saved-sim-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="O mesmo e-mail do CRM"
            />
          </div>
          <div className="min-w-44 flex-1 space-y-1.5">
            <Label htmlFor="saved-sim-password">Senha</Label>
            <Input
              id="saved-sim-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="A mesma senha do CRM"
            />
          </div>
          <Button type="submit" disabled={authPending}>
            {authPending ? "Entrando…" : "Entrar"}
          </Button>
        </form>
        {error ? (
          <p role="alert" className="mt-3 text-xs font-medium text-destructive">
            {error}
          </p>
        ) : null}
      </section>
    );
  }

  return (
    <section className="card-elevated space-y-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Cloud className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <h2 className="font-display text-sm font-semibold text-foreground">
              Simulações salvas na nuvem
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Logado como {userEmail} — a mesma conta do CRM. As simulações ficam salvas com o nome
              do cliente.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={() => void handleSave()}
            disabled={!snapshot || saving || !snapshot?.clientName.trim()}
          >
            {saving ? "Salvando…" : editingId ? "Salvar alterações" : "Salvar simulação"}
          </Button>
          <Button variant="outline" size="sm" onClick={() => void handleSignOut()}>
            <LogOut className="mr-2 h-4 w-4" /> Sair
          </Button>
        </div>
      </div>

      {!snapshot ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Corrija a simulação para poder salvá-la — simulações inválidas não são salvas.
        </p>
      ) : !snapshot.clientName.trim() ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Preencha o nome do cliente no topo da página para salvar esta simulação.
        </p>
      ) : editingId ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Editando a simulação salva de <strong>{snapshot.clientName}</strong> — “Salvar alterações”
          atualiza a mesma simulação.
        </p>
      ) : null}

      {message ? (
        <p role="status" className="text-xs font-medium text-foreground">
          {message}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}

      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nome do cliente…"
          className="pl-8"
          aria-label="Buscar simulação por nome do cliente"
        />
      </div>

      {loading ? (
        <p className="text-xs text-muted-foreground">Carregando simulações…</p>
      ) : items.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {search ? "Nenhuma simulação com esse nome." : "Nenhuma simulação salva ainda."}
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="text-sm font-semibold text-foreground">{item.clientName}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {new Date(item.createdAt).toLocaleDateString("pt-BR")} · Imóvel{" "}
                  {brl(item.propertyValue)} · 1ª parcela {brl(item.firstInstallment)} ({item.system}
                  )
                  {item.mcmvEnabled && item.mcmvVerdict
                    ? ` · MCMV: ${MCMV_VERDICT_LABEL[item.mcmvVerdict]}`
                    : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    onLoad(item);
                    setMessage(`Simulação de ${item.clientName} carregada.`);
                  }}
                >
                  Carregar
                </Button>
                {confirmDeleteId === item.id ? (
                  <>
                    <Button
                      variant="destructive"
                      size="sm"
                      disabled={deletingId === item.id}
                      onClick={() => void handleDelete(item.id)}
                    >
                      Confirmar exclusão
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setConfirmDeleteId(null)}>
                      Cancelar
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Excluir simulação de ${item.clientName}`}
                    onClick={() => setConfirmDeleteId(item.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
