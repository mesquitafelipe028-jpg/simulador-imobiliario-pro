-- Tabela de simulações salvas do Simulador Imobiliário Pro.
--
-- PASSO PENDENTE: rodar este SQL no SQL Editor do Supabase, no MESMO
-- projeto do CRM (project_id ddmjrmtfmbzhsyacctng). Não há conector
-- Supabase disponível para criar a tabela por aqui, e o código do
-- Simulador já está pronto para usá-la — sem ela, o salvamento na nuvem
-- mostra "tabela não encontrada" até o SQL ser executado.
--
-- Segue o mesmo padrão da tabela `leads` do CRM: dono por `user_id`
-- (auth.uid()), RLS por dono, grants só para authenticated, anon sem
-- acesso, índice por dono/data e trigger de updated_at.
CREATE TABLE IF NOT EXISTS public.simulations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  client_name text NOT NULL,
  -- Ligação opcional com o lead do CRM (mesmo banco). Sem FK obrigatória
  -- de integridade cruzada além desta: apagar o lead limpa o vínculo.
  lead_id uuid NULL REFERENCES public.leads(id) ON DELETE SET NULL,
  property_value numeric NOT NULL DEFAULT 0,
  gross_income numeric NOT NULL DEFAULT 0,
  down_payment numeric NOT NULL DEFAULT 0,
  financed_amount numeric NOT NULL DEFAULT 0,
  annual_rate numeric NOT NULL DEFAULT 0,
  months integer NOT NULL DEFAULT 360,
  system text NOT NULL DEFAULT 'SAC' CHECK (system IN ('SAC', 'PRICE')),
  indexer text NOT NULL DEFAULT 'NONE' CHECK (indexer IN ('NONE', 'TR')),
  input_mode text NOT NULL DEFAULT 'RATE' CHECK (input_mode IN ('RATE', 'INSTALLMENT')),
  real_installment numeric NOT NULL DEFAULT 0,
  first_installment numeric NOT NULL DEFAULT 0,
  total_interest numeric NOT NULL DEFAULT 0,
  total_paid numeric NOT NULL DEFAULT 0,
  months_saved integer NOT NULL DEFAULT 0,
  mcmv_enabled boolean NOT NULL DEFAULT false,
  mcmv_band text NULL,
  mcmv_subsidy numeric NOT NULL DEFAULT 0,
  mcmv_verdict text NULL,
  manual_amount numeric NOT NULL DEFAULT 0,
  manual_enabled boolean NOT NULL DEFAULT false,
  manual_every_months integer NOT NULL DEFAULT 12,
  manual_start_month integer NOT NULL DEFAULT 12,
  manual_until_month integer NULL,
  fgts_amount numeric NOT NULL DEFAULT 0,
  fgts_enabled boolean NOT NULL DEFAULT false,
  fgts_every_months integer NOT NULL DEFAULT 24,
  fgts_start_month integer NOT NULL DEFAULT 24,
  fgts_until_month integer NULL,
  overrides jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.simulations TO authenticated;
GRANT ALL ON public.simulations TO service_role;
REVOKE ALL ON public.simulations FROM anon;

ALTER TABLE public.simulations ENABLE ROW LEVEL SECURITY;

CREATE POLICY simulations_select_own ON public.simulations FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));
CREATE POLICY simulations_insert_own ON public.simulations FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY simulations_update_own ON public.simulations FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY simulations_delete_own ON public.simulations FOR DELETE TO authenticated
  USING (user_id = (select auth.uid()));

CREATE INDEX IF NOT EXISTS simulations_user_created_idx
  ON public.simulations (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS simulations_user_client_idx
  ON public.simulations (user_id, client_name);

CREATE OR REPLACE FUNCTION public.set_simulation_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS simulations_updated_at ON public.simulations;
CREATE TRIGGER simulations_updated_at
  BEFORE UPDATE ON public.simulations
  FOR EACH ROW EXECUTE FUNCTION public.set_simulation_updated_at();

COMMENT ON TABLE public.simulations IS
  'Simulações salvas do Simulador Imobiliário Pro, no mesmo projeto Supabase do CRM. Owner UUID gerenciado pelo Auth e imposto pelo RLS; lead_id liga opcionalmente ao lead do CRM.';
