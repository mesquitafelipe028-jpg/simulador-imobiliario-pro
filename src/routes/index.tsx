import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  Banknote,
  Building2,
  Calculator,
  ChevronDown,
  Info,
  Landmark,
  MessageCircle,
  Printer,
  Save,
  User,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NumberField } from "@/components/simulator/field";
import { ExtrasCard } from "@/components/simulator/extras-card";
import { ImpactPanel } from "@/components/simulator/impact-panel";
import { ReverseCalculatorPanel } from "@/components/simulator/reverse-calculator-panel";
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
import { computeReverse } from "@/lib/reverse-calculator";
import { BrokerAuthDialog, useBrokerUser } from "@/components/simulator/broker-auth";
import {
  saveSimulation,
  stashPendingSimulation,
  takePendingSimulation,
  type SimulationPayload,
} from "@/lib/saved-simulations";
import { getSupabase } from "@/lib/supabase-client";
import {
  UNKNOWN_CHARGES,
  type MonthlyCharges,
  type PropertyKind,
} from "@/lib/financing-parameters";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CabeNoBolso — Simulador de financiamento imobiliário" },
      {
        name: "description",
        content:
          "CabeNoBolso: simule financiamento imobiliário em SAC ou PRICE, com aportes manuais e FGTS, e veja ao vivo a economia de juros e o novo prazo de quitação.",
      },
      { property: "og:title", content: "CabeNoBolso — Simulador de financiamento imobiliário" },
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
  const [principal, setPrincipal] = useState(0);
  const [propertyValue, setPropertyValue] = useState(0);
  const [annualRate, setAnnualRate] = useState(0);
  const [months, setMonths] = useState(360);
  const [system, setSystem] = useState<System>("SAC");
  const [inputMode, setInputMode] = useState<"RATE" | "INSTALLMENT">("RATE");
  const [realInstallment, setRealInstallment] = useState(0);
  const [caixaInstallment, setCaixaInstallment] = useState(0);
  const [caixaMonths, setCaixaMonths] = useState(0);
  const [caixaTotal, setCaixaTotal] = useState(0);
  const [manual, setManual] = useState<ExtraConfig>({
    ...defaultExtra(12),
    amount: 0,
    startMonth: 12,
  });
  const [fgts, setFgts] = useState<ExtraConfig>({
    ...defaultExtra(24),
    amount: 0,
    startMonth: 24,
  });
  const [overrides, setOverrides] = useState<Record<number, number>>({});
  const [reverseOpen, setReverseOpen] = useState(false);
  // true quando o usuário preenche a calculadora reversa (ou vem de link dela):
  // os dados dela passam a alimentar a calculadora de amortização.
  const [reverseUsed, setReverseUsed] = useState(false);
  // Calculadora reversa ("quanto posso financiar"): campos próprios, sem login.
  const [calcIncome, setCalcIncome] = useState(0);
  const [calcDownPayment, setCalcDownPayment] = useState(0);
  const [calcFgts, setCalcFgts] = useState(0);
  const [calcPropertyValue, setCalcPropertyValue] = useState(0);
  const [calcBuilderEntry, setCalcBuilderEntry] = useState(0);
  const [calcPropertyKind, setCalcPropertyKind] = useState<PropertyKind>("novo");
  // Cotista FGTS não é presumido: null = não informado (taxa sem desconto).
  const [calcFgtsContributor, setCalcFgtsContributor] = useState<boolean | null>(null);
  const [calcAge, setCalcAge] = useState(0);
  const [calcSystem, setCalcSystem] = useState<System>("SAC");
  const [calcMonths, setCalcMonths] = useState(360);
  const [calcLoanToValuePct, setCalcLoanToValuePct] = useState(0);
  const [calcCharges, setCalcCharges] = useState<MonthlyCharges>(UNKNOWN_CHARGES);
  const [mounted, setMounted] = useState(false);
  const { user: brokerUser } = useBrokerUser();
  const [authOpen, setAuthOpen] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  useEffect(() => {
    setMounted(true);
    // Link compartilhado: valores da simulação vêm na URL e preenchem a tela.
    const params = new URLSearchParams(window.location.search);
    const readNumber = (key: string, apply: (v: number) => void) => {
      const raw = params.get(key);
      if (raw == null) return;
      const value = Number(raw);
      if (Number.isFinite(value) && value > 0) apply(value);
    };
    readNumber("imovel", setPropertyValue);
    readNumber("financiado", setPrincipal);
    readNumber("taxa", setAnnualRate);
    readNumber("prazo", (v) => setMonths(Math.max(1, Math.round(v))));
    if (params.get("calculadora") === "1") {
      setReverseOpen(true);
      setReverseUsed(true);
      readNumber("renda", setCalcIncome);
      readNumber("entrada", setCalcDownPayment);
      readNumber("imovel", setCalcPropertyValue);
      const fgtsRaw = params.get("fgts");
      if (fgtsRaw != null && Number.isFinite(Number(fgtsRaw))) {
        setCalcFgts(Math.max(0, Number(fgtsRaw)));
      }
    }
    const cliente = params.get("cliente");
    if (cliente) setClientName(cliente);
    const sistema = params.get("sistema");
    if (sistema === "SAC" || sistema === "PRICE") setSystem(sistema);
  }, []);

  // Resultado da calculadora reversa (mesma função do painel).
  const reverseResult = useMemo(
    () =>
      computeReverse({
        grossIncome: calcIncome,
        downPayment: calcDownPayment,
        fgtsAvailable: calcFgts,
        builderInstallmentEntry: calcBuilderEntry,
        propertyValue: calcPropertyValue,
        propertyKind: calcPropertyKind,
        fgtsContributor: calcFgtsContributor,
        oldestBuyerAge: calcAge > 0 ? calcAge : null,
        system: calcSystem,
        months: calcMonths,
        officialLoanToValuePct: calcLoanToValuePct > 0 ? calcLoanToValuePct : null,
        charges: calcCharges,
      }),
    [
      calcIncome,
      calcDownPayment,
      calcFgts,
      calcBuilderEntry,
      calcPropertyValue,
      calcPropertyKind,
      calcFgtsContributor,
      calcAge,
      calcSystem,
      calcMonths,
      calcLoanToValuePct,
      calcCharges,
    ],
  );

  // Ao usar a calculadora reversa, a de amortização já usa os dados dela:
  // valor do imóvel sempre; financiado, taxa da faixa, prazo e sistema
  // quando o resultado está completo. Sem usar, nada é aplicado.
  useEffect(() => {
    if (!reverseUsed) return;
    if (calcPropertyValue > 0) setPropertyValue(calcPropertyValue);
    if (reverseResult.verdict !== "sem-dados" && reverseResult.financedAmount > 0) {
      setPrincipal(Math.round(reverseResult.financedAmount * 100) / 100);
      setAnnualRate(reverseResult.annualRate);
      setMonths(reverseResult.months);
      setSystem(reverseResult.system);
      setInputMode("RATE");
    }
  }, [reverseUsed, calcPropertyValue, reverseResult]);

  function markReverseUsed<T>(apply: (v: T) => void) {
    return (v: T) => {
      setReverseUsed(true);
      apply(v);
    };
  }

  const effectivePrincipal = principal;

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
      }),
    [effectivePrincipal, effectiveAnnualRate, months, propertyValue, derived.error, inputMode],
  );
  const canSimulate = validation.valid;
  // Nada preenchido ainda: mostrar orientação, não erro nem resultado.
  const mainBlank =
    principal === 0 && propertyValue === 0 && annualRate === 0 && realInstallment === 0;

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

  const buildPayload = (name: string): SimulationPayload => ({
    clientName: name,
    propertyValue,
    grossIncome: calcIncome,
    downPayment: Math.max(0, propertyValue - effectivePrincipal),
    financedAmount: effectivePrincipal,
    annualRate: effectiveAnnualRate,
    months,
    system,
    inputMode,
    realInstallment,
    firstInstallment: result.firstInstallment,
    totalInterest: result.totalInterest,
    totalPaid: result.totalPaid,
    monthsSaved: result.monthsSaved,
    manual,
    fgts,
    overrides,
  });

  // Quem clicou "Salvar simulação" deslogado não perde os dados: ao concluir
  // o login (Google ou link mágico voltam para cá), salvamos automaticamente.
  useEffect(() => {
    if (!brokerUser) return;
    const pending = takePendingSimulation();
    if (!pending) return;
    const supabase = getSupabase();
    if (!supabase) return;
    saveSimulation(supabase, pending)
      .then(() =>
        setSaveMessage(
          `Simulação de ${pending.clientName || "cliente"} salva na Área do corretor.`,
        ),
      )
      .catch(() =>
        setSaveMessage("Você entrou, mas não foi possível salvar agora. Toque em Salvar de novo."),
      );
  }, [brokerUser]);

  const handleSaveSimulation = async () => {
    let name = clientName.trim();
    if (!name) {
      name = (window.prompt("Nome do cliente para salvar esta simulação:") ?? "").trim();
      if (!name) return;
      setClientName(name);
    }
    const payload = buildPayload(name);
    if (!brokerUser) {
      stashPendingSimulation(payload);
      setAuthOpen(true);
      return;
    }
    const supabase = getSupabase();
    if (!supabase) return;
    try {
      await saveSimulation(supabase, payload);
      setSaveMessage(`Simulação de ${name} salva na Área do corretor.`);
    } catch {
      setSaveMessage("Não foi possível salvar agora. Tente de novo em instantes.");
    }
  };

  const shareOnWhatsApp = () => {
    const params = new URLSearchParams({
      imovel: String(propertyValue),
      financiado: String(effectivePrincipal),
      taxa: String(effectiveAnnualRate),
      prazo: String(months),
      sistema: system,
    });
    const link = `${window.location.origin}${window.location.pathname}?${params.toString()}`;
    const entry = Math.max(0, propertyValue - effectivePrincipal);
    const lines = [
      clientName
        ? `Olá, ${clientName}! Segue a simulação do financiamento:`
        : "Segue a simulação do financiamento:",
      "",
      `Imóvel: ${brl(propertyValue)}`,
      `Entrada: ${brl(entry)}`,
      `Valor financiado: ${brl(effectivePrincipal)}`,
      `Sistema: ${system} em ${months} meses`,
      `Taxa: ${num(effectiveAnnualRate, 2)}% ao ano`,
      `1ª parcela: ${brl(result.firstInstallment)}`,
      `Última parcela: ${brl(result.lastInstallment)}`,
      "",
      "Valores simulados, sujeitos à análise da instituição financeira.",
      `Veja a simulação completa: ${link}`,
      "",
      "CabeNoBolso · por Felipe Mesquita · @felipebragademesquita",
    ];
    window.open(`https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`, "_blank");
  };

  const setOverride = (month: number, value: number | null) =>
    setOverrides((prev) => {
      const next = { ...prev };
      // Digitar 0 (ou valor negativo) limpa o aporte avulso do mês.
      if (value == null || value <= 0) delete next[month];
      else next[month] = value;
      return next;
    });

  return (
    <>
      {mounted && canSimulate ? (
        <PrintReport
          clientName={clientName}
          principal={principal}
          annualRate={effectiveAnnualRate}
          months={months}
          system={system}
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
          <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-5 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-start gap-3 sm:items-center">
              <span className="shrink-0 rounded-md bg-gold/20 p-2 text-gold">
                <Building2 className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h1 className="break-words font-display text-lg font-semibold leading-tight">
                  CabeNoBolso
                </h1>
                <p className="break-words text-xs opacity-85">
                  Simulador de financiamento imobiliário · por Felipe Mesquita ·
                  @felipebragademesquita
                </p>
              </div>
            </div>
            <div className="flex w-full flex-col gap-3 lg:w-auto lg:flex-row lg:items-end">
              <div className="min-w-0 flex-1 space-y-1 lg:flex-none">
                <Label className="text-xs uppercase tracking-wider opacity-90">
                  Nome do cliente
                </Label>
                <div className="relative">
                  <User className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 opacity-60" />
                  <Input
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Opcional"
                    className="min-h-11 w-full border-primary-foreground/25 lg:w-56 bg-primary-foreground/10 pl-8 text-sm text-primary-foreground placeholder:text-primary-foreground/50"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button
                  className="no-print min-h-11 min-w-0 flex-1 whitespace-normal text-center leading-tight bg-[#25d366] font-semibold text-[#06351b] hover:bg-[#1fb857] lg:flex-none"
                  onClick={shareOnWhatsApp}
                  disabled={!canSimulate}
                >
                  <MessageCircle className="mr-2 h-4 w-4 shrink-0" /> Enviar no WhatsApp
                </Button>
                <Button
                  variant="secondary"
                  className="no-print min-h-11 min-w-0 flex-1 whitespace-normal text-center leading-tight lg:flex-none"
                  onClick={() => window.print()}
                  disabled={!canSimulate}
                >
                  <Printer className="mr-2 h-4 w-4 shrink-0" /> Resumo em PDF
                </Button>
                <Button
                  variant="secondary"
                  className="no-print min-h-11 min-w-0 flex-1 whitespace-normal text-center leading-tight lg:flex-none"
                  onClick={handleSaveSimulation}
                  disabled={!canSimulate}
                >
                  <Save className="mr-2 h-4 w-4 shrink-0" /> Salvar simulação
                </Button>
                {brokerUser ? (
                  <Button
                    asChild
                    variant="outline"
                    className="no-print min-h-11 min-w-0 flex-1 whitespace-normal text-center leading-tight lg:flex-none"
                  >
                    <Link to="/corretor">
                      <UserRound className="mr-2 h-4 w-4 shrink-0" /> Área do corretor
                    </Link>
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    className="no-print min-h-11 min-w-0 flex-1 whitespace-normal text-center leading-tight lg:flex-none"
                    onClick={() => setAuthOpen(true)}
                  >
                    <UserRound className="mr-2 h-4 w-4 shrink-0" /> Área do corretor
                  </Button>
                )}
              </div>
            </div>
          </div>
        </header>

        <div className="sticky top-0 z-30 border-b-2 border-gold/60 bg-card/95 backdrop-blur print:hidden">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5 sm:gap-x-6 sm:px-5">
            {canSimulate ? (
              <>
                <span className="text-sm text-muted-foreground">
                  1ª parcela{" "}
                  <strong className="font-display text-lg font-bold tabular-nums text-primary">
                    {brl(result.firstInstallment)}
                  </strong>
                </span>
                <span className="text-sm text-muted-foreground">
                  Última parcela{" "}
                  <strong className="font-display text-lg font-bold tabular-nums text-foreground">
                    {brl(result.lastInstallment)}
                  </strong>
                </span>
              </>
            ) : mainBlank ? (
              <span className="text-sm text-muted-foreground">
                Preencha os parâmetros para ver a parcela
              </span>
            ) : (
              <span className="text-sm font-semibold text-destructive">
                Corrija os dados para ver a parcela
              </span>
            )}
          </div>
        </div>

        <div className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-5 [&>*]:min-w-0">
          {saveMessage ? (
            <p className="rounded-md border border-border bg-muted p-3 text-sm font-medium text-foreground">
              {saveMessage}{" "}
              <Link to="/corretor" className="font-semibold text-primary underline">
                Ver simulações salvas
              </Link>
            </p>
          ) : null}
          {clientName ? (
            <p className="font-display text-sm text-muted-foreground">
              Simulação preparada para{" "}
              <span className="font-semibold text-foreground">{clientName}</span>
            </p>
          ) : null}

          <section className="card-elevated p-4 print-block sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                  Parâmetros do financiamento
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Campos em branco: preencha com os dados do cliente ou use a calculadora abaixo —
                  os dados dela são aplicados aqui automaticamente.
                </p>
              </div>
              <Tabs
                value={inputMode}
                onValueChange={(v) => setInputMode(v as "RATE" | "INSTALLMENT")}
                className="w-full sm:w-auto"
              >
                <TabsList className="grid min-h-11 w-full grid-cols-2 sm:inline-flex sm:w-auto">
                  <TabsTrigger
                    value="RATE"
                    className="min-h-11 min-w-0 whitespace-normal px-2 text-center leading-tight"
                  >
                    A partir da taxa
                  </TabsTrigger>
                  <TabsTrigger
                    value="INSTALLMENT"
                    className="min-h-11 min-w-0 whitespace-normal px-2 text-center leading-tight"
                  >
                    A partir da parcela real
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <NumberField
                label="Valor do imóvel"
                value={propertyValue}
                onChange={setPropertyValue}
                currency
                emptyWhenZero
              />
              <NumberField
                label="Valor financiado"
                value={effectivePrincipal}
                onChange={setPrincipal}
                currency
                emptyWhenZero
              />
              {inputMode === "RATE" ? (
                <NumberField
                  label="Taxa de juros"
                  value={annualRate}
                  onChange={setAnnualRate}
                  step={0.1}
                  suffix="% a.a."
                  emptyWhenZero
                  placeholder="0,00"
                />
              ) : (
                <NumberField
                  label="Valor da 1ª parcela"
                  value={realInstallment}
                  onChange={setRealInstallment}
                  currency
                  emptyWhenZero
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
                  <TabsList className="min-h-11 w-full">
                    <TabsTrigger value="SAC" className="min-h-11 min-w-0 flex-1">
                      SAC
                    </TabsTrigger>
                    <TabsTrigger value="PRICE" className="min-h-11 min-w-0 flex-1">
                      PRICE
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
            </div>

            {inputMode === "INSTALLMENT" && !derived.error ? (
              <div className="mt-4 space-y-2">
                <div className="rounded-lg border border-border bg-muted p-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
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

          <div className="card-elevated flex flex-wrap items-center justify-between gap-3 p-4 [&>div]:min-w-0">
            <div>
              <p className="font-display text-sm font-semibold text-foreground">
                Descubra quanto você pode financiar
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Pela renda e entrada, sem cadastro. Abra só quando for usar.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 w-full whitespace-normal text-center leading-tight sm:w-auto"
              aria-expanded={reverseOpen}
              aria-controls="calculadora-reversa"
              onClick={() => setReverseOpen((open) => !open)}
            >
              <Calculator className="mr-2 h-4 w-4" />
              {reverseOpen ? "Fechar calculadora" : "Abrir calculadora"}
              <ChevronDown
                className={`ml-2 h-4 w-4 transition-transform ${reverseOpen ? "rotate-180" : ""}`}
              />
            </Button>
          </div>

          {reverseOpen ? (
            <div id="calculadora-reversa">
              <ReverseCalculatorPanel
                grossIncome={calcIncome}
                downPayment={calcDownPayment}
                fgtsAvailable={calcFgts}
                builderInstallmentEntry={calcBuilderEntry}
                propertyValue={calcPropertyValue}
                propertyKind={calcPropertyKind}
                fgtsContributor={calcFgtsContributor}
                oldestBuyerAge={calcAge}
                system={calcSystem}
                months={calcMonths}
                officialLoanToValuePct={calcLoanToValuePct}
                charges={calcCharges}
                onGrossIncomeChange={markReverseUsed(setCalcIncome)}
                onDownPaymentChange={markReverseUsed(setCalcDownPayment)}
                onFgtsAvailableChange={markReverseUsed(setCalcFgts)}
                onBuilderInstallmentEntryChange={markReverseUsed(setCalcBuilderEntry)}
                onPropertyValueChange={markReverseUsed(setCalcPropertyValue)}
                onPropertyKindChange={markReverseUsed(setCalcPropertyKind)}
                onFgtsContributorChange={markReverseUsed(setCalcFgtsContributor)}
                onOldestBuyerAgeChange={markReverseUsed(setCalcAge)}
                onSystemChange={markReverseUsed(setCalcSystem)}
                onMonthsChange={markReverseUsed(setCalcMonths)}
                onOfficialLoanToValuePctChange={markReverseUsed(setCalcLoanToValuePct)}
                onChargesChange={markReverseUsed(setCalcCharges)}
              />
            </div>
          ) : null}

          {canSimulate ? (
            <ImpactPanel result={result} />
          ) : mainBlank ? (
            <div className="rounded-lg border border-border bg-muted p-4">
              <p className="text-sm font-semibold text-foreground">Nenhum dado preenchido ainda.</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Preencha valor do imóvel, valor financiado, taxa e prazo acima — ou abra a
                calculadora “Descubra quanto você pode financiar”: os dados preenchidos nela são
                aplicados automaticamente nesta calculadora de amortização.
              </p>
              {!reverseOpen ? (
                <Button
                  type="button"
                  variant="outline"
                  className="mt-3 min-h-11 w-full whitespace-normal text-center leading-tight sm:w-auto"
                  onClick={() => setReverseOpen(true)}
                >
                  <Calculator className="mr-2 h-4 w-4" /> Abrir calculadora
                </Button>
              ) : null}
            </div>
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
              <p className="font-semibold text-foreground">
                Valores sem correção pela TR, seguros e tarifas — no contrato real, a TR corrige o
                saldo devedor e pode alterar os valores ao longo do prazo.
              </p>
            </div>
          </aside>

          <section className="card-elevated p-4 sm:p-5">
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
                emptyWhenZero
              />
              <NumberField
                label="Prazo informado pela Caixa"
                value={caixaMonths}
                onChange={(v) => setCaixaMonths(Math.max(0, Math.round(v)))}
                suffix="meses"
                emptyWhenZero
              />
              <NumberField
                label="Total informado pela Caixa"
                value={caixaTotal}
                onChange={setCaixaTotal}
                currency
                emptyWhenZero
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
            <section className="card-elevated p-4 print-block sm:p-5">
              <h2 className="font-display text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                Evolução do saldo devedor
              </h2>
              <div className="mt-4">
                <BalanceChart result={result} />
              </div>
            </section>
          ) : null}

          {canSimulate ? (
            <section className="card-elevated no-print min-w-0 p-4 sm:p-5">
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
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-11 w-full whitespace-normal text-center leading-tight sm:w-auto"
                    onClick={() => setOverrides({})}
                  >
                    Limpar aportes avulsos
                  </Button>
                ) : null}
              </div>
              <div className="mt-4">
                <ScheduleTable result={result} overrides={overrides} onOverride={setOverride} />
              </div>
            </section>
          ) : null}

          <footer className="border-t border-border pt-4 text-center text-xs font-medium text-foreground/70">
            CabeNoBolso · por Felipe Mesquita · @felipebragademesquita — valores simulados, sujeitos
            à análise da instituição financeira.
          </footer>
        </div>
      </main>
      <BrokerAuthDialog
        open={authOpen}
        onOpenChange={setAuthOpen}
        redirectPath="/"
        reason="Entre para salvar esta simulação na Área do corretor. A calculadora continua aberta, sem login."
      />
    </>
  );
}
