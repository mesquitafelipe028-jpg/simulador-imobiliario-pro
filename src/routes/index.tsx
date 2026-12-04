import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Banknote, Building2, Info, Landmark, Printer, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { NumberField } from "@/components/simulator/field";
import { ExtrasCard } from "@/components/simulator/extras-card";
import { ImpactPanel } from "@/components/simulator/impact-panel";
import { McmvPanel } from "@/components/simulator/mcmv-panel";
import { SavedSimulationsPanel } from "@/components/simulator/saved-simulations-panel";
import type { SavedSimulation, SimulationSnapshot } from "@/lib/saved-simulations";
import { BalanceChart } from "@/components/simulator/balance-chart";
import { ScheduleTable } from "@/components/simulator/schedule-table";
import { PrintReport } from "@/components/simulator/print-report";
import {
  brl,
  defaultExtra,
  num,
  rateFromFirstInstallment,
  simulate,
  validateSimulation,
  type ExtraConfig,
  type System,
} from "@/lib/amortization";
import { computeMcmv, estimateSubsidy } from "@/lib/mcmv";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Simulador de Financiamento Imobiliário — Felipe Mesquita" },
      {
        name: "description",
        content:
          "Simule financiamento imobiliário em SAC ou PRICE, com aportes manuais e FGTS, e veja ao vivo a economia de juros e o novo prazo de quitação.",
      },
      { property: "og:title", content: "Simulador de Financiamento — Felipe Mesquita" },
      {
        property: "og:description",
        content:
          "Ferramenta de negociação: amortização extraordinária, FGTS, economia de juros e novo prazo em tempo real.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Simulador,
});

function Simulador() {
  const [clientName, setClientName] = useState("");
  const [principal, setPrincipal] = useState(250000);
  const [propertyValue, setPropertyValue] = useState(300000);
  const [annualRate, setAnnualRate] = useState(9.5);
  const [months, setMonths] = useState(360);
  const [system, setSystem] = useState<System>("SAC");
  const [indexer, setIndexer] = useState<"NONE" | "TR">("NONE");
  const [inputMode, setInputMode] = useState<"RATE" | "INSTALLMENT">("RATE");
  const [realInstallment, setRealInstallment] = useState(2500);
  const [caixaInstallment, setCaixaInstallment] = useState(0);
  const [caixaMonths, setCaixaMonths] = useState(0);
  const [caixaTotal, setCaixaTotal] = useState(0);
  const [manual, setManual] = useState<ExtraConfig>({
    ...defaultExtra(12),
    amount: 5000,
    startMonth: 12,
  });
  const [fgts, setFgts] = useState<ExtraConfig>({
    ...defaultExtra(24),
    amount: 15000,
    startMonth: 24,
  });
  const [overrides, setOverrides] = useState<Record<number, number>>({});
  const [mcmvEnabled, setMcmvEnabled] = useState(false);
  const [grossIncome, setGrossIncome] = useState(5000);
  const [downPayment, setDownPayment] = useState(20000);
  const [editingSimulationId, setEditingSimulationId] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Modo MCMV: o valor financiado passa a ser derivado do valor do imóvel
  // (imóvel − entrada − subsídio estimado) e o valor do imóvel entra no cálculo.
  const mcmvSubsidy = mcmvEnabled ? estimateSubsidy(grossIncome) : 0;
  const effectivePrincipal = mcmvEnabled
    ? Math.max(0, propertyValue - downPayment - mcmvSubsidy)
    : principal;

  const derived = useMemo(
    () => rateFromFirstInstallment(effectivePrincipal, months, system, realInstallment),
    [effectivePrincipal, months, system, realInstallment],
  );

  const effectiveAnnualRate = inputMode === "RATE" ? annualRate : (derived.annualRate ?? 0);

  // Simulação inválida (taxa zero/negativa, valor financiado zerado ou maior
  // que o imóvel, prazo inválido, parcela real impossível): não renderiza
  // gráfico nem tabela — a tela mostra os erros e o que corrigir.
  const validation = useMemo(
    () =>
      validateSimulation({
        principal: effectivePrincipal,
        annualRate: effectiveAnnualRate,
        months,
        propertyValue,
        rateError: inputMode === "INSTALLMENT" ? derived.error : null,
        mcmv: mcmvEnabled,
      }),
    [
      effectivePrincipal,
      effectiveAnnualRate,
      months,
      propertyValue,
      derived.error,
      inputMode,
      mcmvEnabled,
    ],
  );
  const canSimulate = validation.valid;

  const result = useMemo(
    () =>
      simulate({
        principal: effectivePrincipal,
        annualRate: effectiveAnnualRate,
        months,
        system,
        manual,
        fgts,
        overrides,
      }),
    [effectivePrincipal, effectiveAnnualRate, months, system, manual, fgts, overrides],
  );

  const mcmv = useMemo(
    () =>
      computeMcmv({
        grossIncome,
        propertyValue,
        downPayment,
        firstInstallment: result.firstInstallment,
      }),
    [grossIncome, propertyValue, downPayment, result.firstInstallment],
  );

  const setOverride = (month: number, value: number | null) =>
    setOverrides((prev) => {
      const next = { ...prev };
      // Digitar 0 (ou valor negativo) limpa o aporte avulso do mês.
      if (value == null || value <= 0) delete next[month];
      else next[month] = value;
      return next;
    });

  // Snapshot da simulação atual para salvar na nuvem (null quando inválida).
  const snapshot: SimulationSnapshot | null = useMemo(
    () =>
      canSimulate
        ? {
            clientName,
            leadId: null,
            propertyValue,
            grossIncome,
            downPayment,
            financedAmount: effectivePrincipal,
            annualRate: effectiveAnnualRate,
            months,
            system,
            indexer,
            inputMode,
            realInstallment,
            firstInstallment: result.firstInstallment,
            totalInterest: result.totalInterest,
            totalPaid: result.totalPaid,
            monthsSaved: result.monthsSaved,
            mcmvEnabled,
            mcmvBand: mcmv.band?.label ?? null,
            mcmvSubsidy: mcmv.subsidy,
            mcmvVerdict: mcmv.verdict,
            manual,
            fgts,
            overrides,
          }
        : null,
    [
      canSimulate,
      clientName,
      propertyValue,
      grossIncome,
      downPayment,
      effectivePrincipal,
      effectiveAnnualRate,
      months,
      system,
      indexer,
      inputMode,
      realInstallment,
      result.firstInstallment,
      result.totalInterest,
      result.totalPaid,
      result.monthsSaved,
      mcmvEnabled,
      mcmv,
      manual,
      fgts,
      overrides,
    ],
  );

  // Carrega uma simulação salva: restaura todos os parâmetros como estavam.
  const handleLoadSimulation = (saved: SavedSimulation) => {
    setClientName(saved.clientName);
    setPropertyValue(saved.propertyValue);
    setPrincipal(saved.financedAmount);
    setAnnualRate(saved.annualRate);
    setMonths(saved.months);
    setSystem(saved.system);
    setIndexer(saved.indexer);
    setInputMode(saved.inputMode);
    setRealInstallment(saved.realInstallment);
    setManual(saved.manual);
    setFgts(saved.fgts);
    setOverrides(saved.overrides);
    setMcmvEnabled(saved.mcmvEnabled);
    setGrossIncome(saved.grossIncome);
    setDownPayment(saved.downPayment);
    setEditingSimulationId(saved.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <>
      {mounted && canSimulate ? (
        <PrintReport
          clientName={clientName}
          principal={principal}
          annualRate={effectiveAnnualRate}
          months={months}
          system={system}
          indexer={indexer}
          caixaInstallment={caixaInstallment}
          caixaMonths={caixaMonths}
          caixaTotal={caixaTotal}
          manual={manual}
          fgts={fgts}
          overrides={overrides}
          result={result}
        />
      ) : null}
      <main className="min-h-screen bg-background pb-16 print:hidden">
        <header className="border-b border-border bg-primary text-primary-foreground">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-5">
            <div className="flex items-center gap-3">
              <span className="rounded-md bg-primary-foreground/10 p-2">
                <Building2 className="h-5 w-5" />
              </span>
              <div>
                <h1 className="font-display text-lg font-semibold leading-tight">
                  Simulador de Financiamento — Felipe Mesquita
                </h1>
                <p className="text-xs opacity-70">
                  @felipemesquita.imoveis · MCMV e crédito imobiliário
                </p>
              </div>
            </div>
            <div className="flex items-end gap-3">
              <div className="space-y-1">
                <Label className="text-[11px] uppercase tracking-wider opacity-70">
                  Nome do cliente
                </Label>
                <div className="relative">
                  <User className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 opacity-60" />
                  <Input
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Opcional"
                    className="h-9 w-56 border-primary-foreground/25 bg-primary-foreground/10 pl-8 text-sm text-primary-foreground placeholder:text-primary-foreground/50"
                  />
                </div>
              </div>
              <Button variant="secondary" className="no-print h-9" onClick={() => window.print()}>
                <Printer className="mr-2 h-4 w-4" /> Resumo em PDF
              </Button>
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-6xl space-y-6 px-5 py-7">
          {clientName ? (
            <p className="font-display text-sm text-muted-foreground">
              Simulação preparada para{" "}
              <span className="font-semibold text-foreground">{clientName}</span>
            </p>
          ) : null}

          <SavedSimulationsPanel
            snapshot={snapshot}
            editingId={editingSimulationId}
            onSaved={(id) => setEditingSimulationId(id)}
            onLoad={handleLoadSimulation}
            onEditingChange={setEditingSimulationId}
          />

          <section className="card-elevated p-5 print-block">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                Parâmetros do financiamento
              </h2>
              <Tabs
                value={inputMode}
                onValueChange={(v) => setInputMode(v as "RATE" | "INSTALLMENT")}
              >
                <TabsList className="h-9">
                  <TabsTrigger value="RATE">A partir da taxa</TabsTrigger>
                  <TabsTrigger value="INSTALLMENT">A partir da parcela real</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
              <NumberField
                label="Valor do imóvel"
                value={propertyValue}
                onChange={setPropertyValue}
                currency
              />
              <NumberField
                label="Valor financiado"
                value={effectivePrincipal}
                onChange={setPrincipal}
                currency
                disabled={mcmvEnabled}
              />
              {inputMode === "RATE" ? (
                <NumberField
                  label="Taxa de juros"
                  value={annualRate}
                  onChange={setAnnualRate}
                  step={0.1}
                  suffix="% a.a."
                />
              ) : (
                <NumberField
                  label="Valor da 1ª parcela"
                  value={realInstallment}
                  onChange={setRealInstallment}
                  currency
                />
              )}
              <NumberField
                label="Prazo"
                value={months}
                onChange={(v) => setMonths(Math.max(1, Math.round(v)))}
                step={12}
                suffix="meses"
                min={1}
              />
              <div className="space-y-1.5">
                <Label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Sistema de amortização
                </Label>
                <Tabs value={system} onValueChange={(v) => setSystem(v as System)}>
                  <TabsList className="h-10 w-full">
                    <TabsTrigger value="SAC" className="flex-1">
                      SAC
                    </TabsTrigger>
                    <TabsTrigger value="PRICE" className="flex-1">
                      PRICE
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Indexador
                </Label>
                <Tabs value={indexer} onValueChange={(v) => setIndexer(v as "NONE" | "TR")}>
                  <TabsList className="h-10 w-full">
                    <TabsTrigger value="NONE" className="flex-1">
                      Sem indexador
                    </TabsTrigger>
                    <TabsTrigger value="TR" className="flex-1">
                      TR
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
            </div>

            {inputMode === "INSTALLMENT" && !derived.error ? (
              <div className="mt-4 space-y-2">
                <div className="rounded-lg border border-border bg-muted p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Taxa mensal equivalente identificada
                  </p>
                  <p className="mt-1 font-display text-lg font-semibold tabular-nums text-foreground">
                    {num((derived.monthlyRate ?? 0) * 100, 4)}% a.m.{" "}
                    <span className="text-sm font-normal text-muted-foreground">
                      ≈ {num(derived.annualRate ?? 0, 2)}% a.a.
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Calculada a partir da 1ª parcela de {brl(realInstallment)} ({system}) e usada em
                    todo o restante da simulação.
                  </p>
                </div>
                {derived.warning ? (
                  <p className="rounded-lg border border-border bg-background p-3 text-xs font-semibold text-foreground">
                    {derived.warning}
                  </p>
                ) : null}
              </div>
            ) : null}
          </section>

          <div className="card-elevated flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-display text-sm font-semibold text-foreground">
                Modo MCMV — Cabe no bolso
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {mcmvEnabled
                  ? "Ativo: o valor financiado é calculado do valor do imóvel, da entrada e do subsídio estimado."
                  : "Ative para ver se a parcela cabe na renda da família, com faixa e subsídio estimados."}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="mcmv-toggle" className="text-xs font-medium text-muted-foreground">
                {mcmvEnabled ? "Ativado" : "Desativado"}
              </Label>
              <Switch id="mcmv-toggle" checked={mcmvEnabled} onCheckedChange={setMcmvEnabled} />
            </div>
          </div>

          {mcmvEnabled ? (
            <McmvPanel
              grossIncome={grossIncome}
              downPayment={downPayment}
              onGrossIncomeChange={setGrossIncome}
              onDownPaymentChange={setDownPayment}
              propertyValue={propertyValue}
              firstInstallment={result.firstInstallment}
              system={system}
              clientName={clientName}
              result={mcmv}
              simulationValid={canSimulate}
            />
          ) : null}

          {canSimulate ? (
            <ImpactPanel result={result} />
          ) : (
            <div
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/10 p-4"
            >
              <p className="text-sm font-semibold text-destructive">
                Simulação inválida — corrija os dados para ver os resultados.
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-destructive">
                {validation.errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            </div>
          )}

          <aside
            className="flex gap-3 rounded-lg border border-border bg-muted p-4"
            aria-label="Aviso sobre a simulação"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="space-y-1 text-xs leading-relaxed text-muted-foreground">
              <p>
                Esta é uma simulação educativa baseada nos parâmetros informados. Os valores reais
                podem variar conforme TR, seguros, tarifas, data da amortização e condições do
                contrato. A simulação não substitui a proposta ou o cálculo oficial da instituição
                financeira.
              </p>
              {indexer === "TR" ? (
                <p className="font-semibold text-foreground">
                  Valores não incluem correção pela TR — a taxa TR pode alterar o saldo devedor e os
                  valores reais ao longo do contrato.
                </p>
              ) : null}
            </div>
          </aside>

          <section className="card-elevated p-5">
            <div>
              <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                Referência da Simulação Caixa
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Preenchimento manual e opcional para comparação. Estes valores não alteram a
                simulação matemática.
              </p>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <NumberField
                label="Parcela informada pela Caixa"
                value={caixaInstallment}
                onChange={setCaixaInstallment}
                currency
              />
              <NumberField
                label="Prazo informado pela Caixa"
                value={caixaMonths}
                onChange={(v) => setCaixaMonths(Math.max(0, Math.round(v)))}
                suffix="meses"
              />
              <NumberField
                label="Total informado pela Caixa"
                value={caixaTotal}
                onChange={setCaixaTotal}
                currency
              />
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <ExtrasCard
              title="Aportes manuais recorrentes"
              hint="Amortização extraordinária com recursos próprios"
              icon={<Banknote className="h-4 w-4" />}
              config={manual}
              onChange={setManual}
            />
            <ExtrasCard
              title="Aportes de FGTS"
              hint="Regra padrão: a cada 24 meses"
              icon={<Landmark className="h-4 w-4" />}
              config={fgts}
              onChange={setFgts}
            />
          </section>

          {canSimulate ? (
            <section className="card-elevated p-5 print-block">
              <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                Evolução do saldo devedor
              </h2>
              <div className="mt-4">
                <BalanceChart result={result} />
              </div>
            </section>
          ) : null}

          {canSimulate ? (
            <section className="card-elevated no-print p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                    Tabela de parcelas
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Informe um aporte avulso em um mês específico — ele se soma aos aportes
                    recorrentes (manual e FGTS) daquele mês. Digite 0 para remover o aporte avulso.
                  </p>
                </div>
                {Object.keys(overrides).length > 0 ? (
                  <Button variant="outline" size="sm" onClick={() => setOverrides({})}>
                    Limpar aportes avulsos
                  </Button>
                ) : null}
              </div>
              <div className="mt-4">
                <ScheduleTable result={result} overrides={overrides} onOverride={setOverride} />
              </div>
            </section>
          ) : null}

          <footer className="pt-2 text-center text-xs text-muted-foreground">
            Felipe Mesquita · @felipemesquita.imoveis — valores simulados, sujeitos à análise da
            instituição financeira.
          </footer>
        </div>
      </main>
    </>
  );
}
