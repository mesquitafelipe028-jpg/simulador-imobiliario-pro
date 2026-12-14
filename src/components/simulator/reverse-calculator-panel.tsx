import { AlertTriangle, Calculator, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NumberField } from "@/components/simulator/field";
import { brl, num, type System } from "@/lib/amortization";
import type { MonthlyCharges, PropertyKind } from "@/lib/financing-parameters";
import { MCMV_DISCLAIMER } from "@/lib/mcmv";
import {
  REVERSE_VERDICT_LABEL,
  computeReverse,
  type ReverseVerdict,
} from "@/lib/reverse-calculator";

/** WhatsApp comercial do Felipe. */
const WHATSAPP_NUMBER = "5585981403048";

const VERDICT_STYLE: Record<ReverseVerdict, { badge: string; box: string }> = {
  "renda-da": { badge: "bg-emerald-600 text-white", box: "bg-emerald-600/10" },
  apertado: { badge: "bg-amber-500 text-white", box: "bg-amber-500/10" },
  "renda-nao-da": { badge: "bg-red-600 text-white", box: "bg-red-600/10" },
  "sem-dados": { badge: "bg-muted text-muted-foreground", box: "bg-muted" },
};

function Row({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 border-b border-border/60 py-2.5 last:border-0">
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-sm text-muted-foreground">{label}</p>
        {hint ? (
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{hint}</p>
        ) : null}
      </div>
      <p className="min-w-0 break-words text-right font-display text-base font-semibold tabular-nums text-foreground">
        {value}
      </p>
    </div>
  );
}

const selectClass =
  "min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm font-medium text-foreground";

interface ReverseCalculatorPanelProps {
  grossIncome: number;
  downPayment: number;
  fgtsAvailable: number;
  builderInstallmentEntry: number;
  propertyValue: number;
  propertyKind: PropertyKind;
  /** Trabalha há 3 anos ou mais sob regime do FGTS? null = não informado. */
  fgtsContributor: boolean | null;
  oldestBuyerAge: number;
  system: System;
  months: number;
  /** Cota máxima oficial informada (% do imóvel); 0 = não informada. */
  officialLoanToValuePct: number;
  charges: MonthlyCharges;
  onGrossIncomeChange: (v: number) => void;
  onDownPaymentChange: (v: number) => void;
  onFgtsAvailableChange: (v: number) => void;
  onBuilderInstallmentEntryChange: (v: number) => void;
  onPropertyValueChange: (v: number) => void;
  onPropertyKindChange: (v: PropertyKind) => void;
  onFgtsContributorChange: (v: boolean | null) => void;
  onOldestBuyerAgeChange: (v: number) => void;
  onSystemChange: (v: System) => void;
  onMonthsChange: (v: number) => void;
  onOfficialLoanToValuePctChange: (v: number) => void;
  onChargesChange: (v: MonthlyCharges) => void;
}

export function ReverseCalculatorPanel(props: ReverseCalculatorPanelProps) {
  const {
    grossIncome,
    downPayment,
    fgtsAvailable,
    builderInstallmentEntry,
    propertyValue,
    propertyKind,
    fgtsContributor,
    oldestBuyerAge,
    system,
    months,
    officialLoanToValuePct,
    charges,
  } = props;
  const result = computeReverse({
    grossIncome,
    downPayment,
    fgtsAvailable,
    builderInstallmentEntry,
    propertyValue,
    propertyKind,
    fgtsContributor,
    oldestBuyerAge: oldestBuyerAge > 0 ? oldestBuyerAge : null,
    system,
    months,
    officialLoanToValuePct: officialLoanToValuePct > 0 ? officialLoanToValuePct : null,
    charges,
  });
  const style = VERDICT_STYLE[result.verdict];
  const partialInstallment = result.installment.unknownComponents.length > 0;

  const verdictText =
    result.verdict === "sem-dados"
      ? "Preencha sua renda, a entrada que você tem e o valor do imóvel que você quer."
      : result.verdict === "renda-da"
        ? result.financedAmount > 0
          ? result.missingCashEntry > 0
            ? `Sua renda aguenta a prestação estimada e a entrada fecha contando a parte parcelada com a construtora. Em mãos ainda faltam ${brl(result.missingCashEntry)} — vale confirmar as condições do parcelamento.`
            : `Com a entrada que você tem, a prestação estimada fica dentro dos ~30% da sua renda. Vale avançar para a simulação oficial.`
          : "Sua entrada cobre o valor do imóvel — nem precisaria financiar esse valor."
        : result.verdict === "apertado"
          ? `Sua renda aguenta a prestação estimada, mas falta ${brl(result.missingEntry)} de entrada para fechar esse imóvel. Dá para parcelar a entrada com a construtora em muitos casos — me chama que eu vejo as opções.`
          : `Para esse imóvel, faltam ${brl(result.missingEntry)} de entrada e a prestação passaria de 35% da sua renda. Vale olhar um imóvel de menor valor, compor renda com alguém da família ou juntar mais entrada.`;

  const openWhatsApp = () => {
    const params = new URLSearchParams({
      calculadora: "1",
      renda: String(grossIncome),
      entrada: String(downPayment),
      fgts: String(fgtsAvailable),
      imovel: String(propertyValue),
    });
    const link = `${window.location.origin}${window.location.pathname}?${params.toString()}`;
    const lines = [
      "Olá, Felipe! Fiz a calculadora “quanto posso financiar” no CabeNoBolso:",
      "",
      `Renda familiar bruta: ${brl(grossIncome)}`,
      `Entrada que tenho: ${brl(downPayment)}${fgtsAvailable > 0 ? ` + FGTS ${brl(fgtsAvailable)}` : ""}${builderInstallmentEntry > 0 ? ` + entrada parcelada ${brl(builderInstallmentEntry)}` : ""}`,
      `Imóvel que quero: ${brl(propertyValue)} (${propertyKind})`,
      ...(result.subsidy > 0 ? [`Subsídio estimado: ${brl(result.subsidy)}`] : []),
      `Valor financiável estimado: ${brl(result.financedAmount)}`,
      `Prestação mensal estimada: ${brl(result.firstInstallment)} (${result.system}, ${result.months} meses${partialInstallment ? ", sem seguros/tarifa/TR" : ""})`,
      ...(result.missingEntry > 0
        ? [`Falta de entrada estimada: ${brl(result.missingEntry)}`]
        : []),
      `Resultado: ${REVERSE_VERDICT_LABEL[result.verdict]}`,
      "",
      "Quero ajuda para aprovar meu financiamento. Pode me orientar?",
      link,
    ];
    window.open(
      `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`,
      "_blank",
    );
  };

  const setCharge = (key: keyof MonthlyCharges, value: number) =>
    props.onChargesChange({ ...charges, [key]: value > 0 ? value : null });

  return (
    <section
      className="card-elevated min-w-0 space-y-5 border-2 border-gold/50 p-4 sm:p-5"
      aria-label="Descubra quanto você pode financiar"
    >
      <div className="flex min-w-0 items-start gap-2 sm:items-center">
        <span className="shrink-0 rounded-md bg-gold/20 p-2">
          <Calculator className="h-4 w-4 text-gold" />
        </span>
        <div className="min-w-0">
          <h2 className="break-words font-display text-base font-semibold text-foreground">
            Descubra quanto você pode financiar
          </h2>
          <p className="text-xs text-muted-foreground">
            Informe sua renda, a entrada que você tem e o valor do imóvel — a resposta sai na hora,
            sem cadastro. Os dados preenchidos aqui são aplicados automaticamente na calculadora de
            amortização acima.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <NumberField
          label="Renda familiar bruta"
          value={grossIncome}
          onChange={props.onGrossIncomeChange}
          currency
          emptyWhenZero
        />
        <NumberField
          label="Entrada que você tem"
          value={downPayment}
          onChange={props.onDownPaymentChange}
          currency
          emptyWhenZero
        />
        <NumberField
          label="FGTS disponível (opcional)"
          value={fgtsAvailable}
          onChange={props.onFgtsAvailableChange}
          currency
          emptyWhenZero
        />
        <NumberField
          label="Valor do imóvel desejado"
          value={propertyValue}
          onChange={props.onPropertyValueChange}
          currency
          emptyWhenZero
        />
        <NumberField
          label="Entrada parcelada c/ construtora (opcional)"
          value={builderInstallmentEntry}
          onChange={props.onBuilderInstallmentEntryChange}
          currency
          emptyWhenZero
        />
        <div className="space-y-1.5">
          <Label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Trabalha há 3 anos ou mais com FGTS?
          </Label>
          <select
            className={selectClass}
            value={fgtsContributor == null ? "" : fgtsContributor ? "sim" : "nao"}
            onChange={(e) =>
              props.onFgtsContributorChange(e.target.value === "" ? null : e.target.value === "sim")
            }
          >
            <option value="">Não informado</option>
            <option value="sim">Sim, 3 anos ou mais</option>
            <option value="nao">Não</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Tipo do imóvel
          </Label>
          <select
            className={selectClass}
            value={propertyKind}
            onChange={(e) => props.onPropertyKindChange(e.target.value as PropertyKind)}
          >
            <option value="novo">Novo / na planta</option>
            <option value="usado">Usado</option>
          </select>
        </div>
        <NumberField
          label="Idade do comprador mais velho (opcional)"
          value={oldestBuyerAge}
          onChange={(v) => props.onOldestBuyerAgeChange(Math.max(0, Math.round(v)))}
          suffix="anos"
          emptyWhenZero
        />
        <div className="space-y-1.5">
          <Label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Sistema de amortização
          </Label>
          <Tabs value={system} onValueChange={(v) => props.onSystemChange(v as System)}>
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
        <NumberField
          label="Prazo"
          value={months}
          onChange={(v) => props.onMonthsChange(Math.max(1, Math.round(v)))}
          step={12}
          suffix="meses"
          min={1}
        />
        <NumberField
          label="Cota máx. da Caixa, se souber (opcional)"
          value={officialLoanToValuePct}
          onChange={props.onOfficialLoanToValuePctChange}
          suffix="% do imóvel"
          emptyWhenZero
        />
      </div>

      <details className="min-w-0 rounded-lg border border-border p-3 sm:p-4">
        <summary className="min-h-11 cursor-pointer text-sm font-medium text-foreground">
          Já tem uma simulação oficial? Informe seguros e tarifa para a prestação ficar completa
        </summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <NumberField
            label="Seguro MIP mensal"
            value={charges.mipMonthly ?? 0}
            onChange={(v) => setCharge("mipMonthly", v)}
            currency
            emptyWhenZero
          />
          <NumberField
            label="Seguro DFI mensal"
            value={charges.dfiMonthly ?? 0}
            onChange={(v) => setCharge("dfiMonthly", v)}
            currency
            emptyWhenZero
          />
          <NumberField
            label="Tarifa de administração mensal"
            value={charges.adminFeeMonthly ?? 0}
            onChange={(v) => setCharge("adminFeeMonthly", v)}
            currency
            emptyWhenZero
          />
          <NumberField
            label="TR mensal estimada"
            value={(charges.trMonthlyRate ?? 0) * 100}
            onChange={(v) =>
              props.onChargesChange({
                ...charges,
                trMonthlyRate: v > 0 ? v / 100 : null,
              })
            }
            suffix="% a.m."
            emptyWhenZero
          />
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          Sem esses valores, a prestação exibida é parcial (amortização + juros) e a Caixa vai
          cobrar mais. Não inventamos esses números: eles vêm da sua simulação oficial.
        </p>
      </details>

      <div className={`flex flex-wrap items-center gap-3 rounded-lg p-4 ${style.box}`}>
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${style.badge}`}>
          {REVERSE_VERDICT_LABEL[result.verdict]}
        </span>
        <p className="min-w-0 flex-1 basis-full text-sm leading-relaxed text-foreground sm:basis-auto">
          {verdictText}
        </p>
      </div>

      {result.verdict !== "sem-dados" ? (
        <Card className="p-4">
          <Row
            label="Valor financiável estimado"
            value={brl(result.financedAmount)}
            hint={
              result.loanToValueApplied != null
                ? `Prestação de até ~30% da renda (${brl(result.maxInstallment)}) e cota de ${num(result.loanToValueApplied * 100, 0)}% do imóvel (${result.loanToValueSource === "informada" ? "informada por você" : "regra calibrada"})`
                : `Limitado pela prestação de até ~30% da renda (${brl(result.maxInstallment)}). A cota máxima da Caixa ainda pode reduzir esse valor — ela não está calibrada aqui.`
            }
          />
          <Row
            label={`Prestação mensal estimada (1ª prestação${partialInstallment ? ", parcial" : ""})`}
            value={brl(result.firstInstallment)}
            hint={`Sistema ${result.system} em ${result.months} meses · taxa estimada de ${num(result.annualRate, 2)}% ao ano${result.band ? ` · ${result.band.label} do MCMV` : " · fora das faixas do MCMV"}${result.annualRateIfContributor != null && result.annualRateIfContributor !== result.annualRate ? ` · se for cotista FGTS há 3+ anos, a taxa cai para ${num(result.annualRateIfContributor, 2)}% ao ano` : ""}`}
          />
          <Row
            label="Componentes da 1ª prestação"
            value={`${brl(result.installment.amortization + result.installment.interest)}`}
            hint={`Amortização ${brl(result.installment.amortization)} + juros ${brl(result.installment.interest)}${result.installment.mip > 0 ? ` + MIP ${brl(result.installment.mip)}` : ""}${result.installment.dfi > 0 ? ` + DFI ${brl(result.installment.dfi)}` : ""}${result.installment.adminFee > 0 ? ` + tarifa ${brl(result.installment.adminFee)}` : ""}${result.installment.trCorrection > 0 ? ` · correção TR estimada do saldo: ${brl(result.installment.trCorrection)}` : ""}${partialInstallment ? ` · não inclui: ${result.installment.unknownComponents.join(", ")}` : ""}`}
          />
          <Row
            label="Entrada necessária estimada"
            value={brl(result.requiredEntry)}
            hint={
              result.subsidy > 0
                ? `Já abatido o subsídio ${result.subsidyKind === "informado" ? "informado" : "estimado"} de ${brl(result.subsidy)}`
                : "Sem subsídio estimado para essa renda/imóvel"
            }
          />
          {result.missingEntry > 0 ? (
            <Row
              label="Quanto falta de entrada"
              value={brl(result.missingEntry)}
              hint={`Você informou ${brl(result.cashEntry)} em mãos${fgtsAvailable > 0 ? " (com FGTS)" : ""}${builderInstallmentEntry > 0 ? ` + ${brl(builderInstallmentEntry)} parcelada com a construtora` : ""}`}
            />
          ) : result.missingCashEntry > 0 ? (
            <Row
              label="Falta em mãos (coberta pela parcelada)"
              value={brl(result.missingCashEntry)}
              hint="A entrada fecha contando a parte parcelada com a construtora — confirme as condições do parcelamento."
            />
          ) : null}
          {result.subsidy > 0 ? (
            <Row
              label={`Subsídio ${result.subsidyKind === "informado" ? "informado" : "estimado"} (MCMV)`}
              value={brl(result.subsidy)}
              hint="Estimativa pelo fator renda; o valor real depende da cidade e da composição familiar"
            />
          ) : null}
          {result.band && !result.withinCeiling ? (
            <Row
              label="Teto do MCMV para sua faixa"
              value={brl(result.band.propertyCeiling)}
              hint="Esse imóvel está acima do teto do programa para a sua renda — sem subsídio nesse valor"
            />
          ) : null}
        </Card>
      ) : null}

      <Button
        className="min-h-11 w-full whitespace-normal text-center leading-tight bg-[#25d366] font-semibold text-[#06351b] hover:bg-[#1fb857] sm:w-auto"
        onClick={openWhatsApp}
        disabled={result.verdict === "sem-dados"}
      >
        <MessageCircle className="mr-2 h-4 w-4" /> Quero ajuda para aprovar meu financiamento
      </Button>

      <aside
        className="flex gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4"
        aria-label="Aviso sobre as estimativas da calculadora"
      >
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
        <div className="space-y-1 text-xs leading-relaxed text-muted-foreground">
          <p>
            <span className="font-semibold text-foreground">{MCMV_DISCLAIMER}</span> A estimativa
            considera prestação de até ~30% da renda bruta (recomendação, não regra oficial) e
            sistema {result.system} em {result.months} meses. Custos de ITBI e registro são à parte.
          </p>
          {result.warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </div>
      </aside>
    </section>
  );
}
