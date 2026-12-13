export type System = "SAC" | "PRICE";

export interface ExtraConfig {
  enabled: boolean;
  amount: number;
  everyMonths: number;
  startMonth: number;
  untilMonth: number | null;
}

export interface SimulationInput {
  principal: number;
  annualRate: number; // % a.a.
  months: number;
  system: System;
  manual: ExtraConfig;
  fgts: ExtraConfig;
  /**
   * month -> one-off extra payment for that month. It is ADDED on top of
   * the recurring manual/FGTS amounts due that month — it never replaces
   * them. Entries <= 0 are ignored (typing 0 clears the one-off payment).
   */
  overrides: Record<number, number>;
}

export interface ScheduleRow {
  month: number;
  openingBalance: number;
  interest: number;
  amortization: number;
  installment: number;
  manualExtra: number;
  fgtsExtra: number;
  extra: number;
  balance: number;
}

export interface SimulationResult {
  monthlyRate: number;
  baseline: ScheduleRow[];
  schedule: ScheduleRow[];
  baseTotalInterest: number;
  baseTotalPaid: number;
  totalInterest: number;
  totalPaid: number;
  interestSaved: number;
  interestSavedPct: number;
  totalPaidSavedPct: number;
  totalManual: number;
  totalFgts: number;
  totalExtra: number;
  newTerm: number;
  monthsSaved: number;
  firstInstallment: number;
  lastInstallment: number;
}

export const defaultExtra = (everyMonths: number): ExtraConfig => ({
  enabled: false,
  amount: 0,
  everyMonths,
  startMonth: everyMonths,
  untilMonth: null,
});

export interface SimulationValidation {
  valid: boolean;
  errors: string[];
}

export interface SimulationValidationInput {
  principal: number;
  annualRate: number; // % a.a.
  months: number;
  /** Valor do imóvel (R$), quando informado. */
  propertyValue?: number;
  /** Erro já apurado ao derivar a taxa da 1ª parcela (modo "parcela real"). */
  rateError?: string | null;
  /** true quando o valor financiado é derivado pelo Modo MCMV. */
  mcmv?: boolean;
}

const MAX_MONTHS = 420; // 35 anos, prazo máximo usual do financiamento

/**
 * Validação básica da simulação. Uma simulação inválida não deve renderizar
 * gráfico nem tabela: a tela mostra estes erros e o que corrigir.
 */
export function validateSimulation(input: SimulationValidationInput): SimulationValidation {
  const { principal, annualRate, months, propertyValue, rateError, mcmv } = input;
  const errors: string[] = [];

  if (!Number.isFinite(principal) || principal <= 0) {
    errors.push(
      mcmv
        ? "A entrada disponível + o subsídio estimado cobrem o valor do imóvel — não há valor a financiar. Reduza a entrada ou aumente o valor do imóvel."
        : "Informe um valor financiado maior que zero.",
    );
  } else if (propertyValue != null && propertyValue > 0 && principal > propertyValue) {
    errors.push("O valor financiado não pode ser maior que o valor do imóvel — revise os valores.");
  }
  if (mcmv && (propertyValue == null || propertyValue <= 0)) {
    errors.push("Informe um valor do imóvel maior que zero para o Modo MCMV.");
  }
  if (!Number.isFinite(months) || months < 1 || months > MAX_MONTHS) {
    errors.push(`Informe um prazo entre 1 e ${MAX_MONTHS} meses (até 35 anos).`);
  }
  if (rateError) {
    errors.push(rateError);
  } else if (!Number.isFinite(annualRate) || annualRate <= 0) {
    errors.push(
      "Informe uma taxa de juros maior que zero — com taxa zero ou negativa a simulação não é válida.",
    );
  } else if (annualRate > 100) {
    errors.push("A taxa de juros informada está alta demais — confira o valor (em % ao ano).");
  }

  const uniqueErrors = [...new Set(errors)];
  return { valid: uniqueErrors.length === 0, errors: uniqueErrors };
}

export const monthlyRateFromAnnual = (annualRate: number) =>
  Math.pow(1 + annualRate / 100, 1 / 12) - 1;

/** Annual equivalent (% a.a.) of a monthly rate (decimal). */
export const annualRateFromMonthly = (monthlyRate: number) =>
  (Math.pow(1 + monthlyRate, 12) - 1) * 100;

const pricePayment = (principal: number, months: number, monthlyRate: number) =>
  monthlyRate === 0
    ? principal / months
    : (principal * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -months));

export interface RateFromInstallment {
  /** monthly rate as decimal, null when not solvable */
  monthlyRate: number | null;
  /** equivalent annual rate in % a.a. */
  annualRate: number | null;
  error: string | null;
  warning: string | null;
}

/**
 * Derive the monthly rate implied by a real first installment.
 * SAC: closed form. PRICE: bisection on the fixed-payment formula (1e-10 precision).
 */
export function rateFromFirstInstallment(
  principal: number,
  months: number,
  system: System,
  firstInstallment: number,
): RateFromInstallment {
  const invalid = (error: string): RateFromInstallment => ({
    monthlyRate: null,
    annualRate: null,
    error,
    warning: null,
  });

  if (principal <= 0 || months <= 0) return invalid("Informe valor financiado e prazo válidos.");
  if (firstInstallment <= 0) return invalid("Informe o valor da 1ª parcela.");

  const minInstallment = principal / months; // taxa zero
  if (firstInstallment <= minInstallment + 1e-9) {
    return invalid(
      "A parcela informada é menor do que o valor mínimo possível para esse valor financiado e prazo — verifique os dados.",
    );
  }

  let monthlyRate: number;

  if (system === "SAC") {
    monthlyRate = (firstInstallment - principal / months) / principal;
  } else {
    let lo = 1e-12;
    let hi = 1;
    if (pricePayment(principal, months, hi) < firstInstallment) {
      return invalid("A parcela informada é alta demais para esse valor financiado e prazo.");
    }
    for (let i = 0; i < 200; i++) {
      const mid = (lo + hi) / 2;
      if (pricePayment(principal, months, mid) < firstInstallment) lo = mid;
      else hi = mid;
      if (hi - lo < 1e-10) break;
    }
    monthlyRate = (lo + hi) / 2;
  }

  if (!Number.isFinite(monthlyRate) || monthlyRate <= 0) {
    return invalid(
      "A parcela informada é menor do que o valor mínimo possível para esse valor financiado e prazo — verifique os dados.",
    );
  }

  return {
    monthlyRate,
    annualRate: annualRateFromMonthly(monthlyRate),
    error: null,
    warning:
      monthlyRate > 0.05
        ? "Taxa efetiva muito alta (acima de 5% ao mês) — confira os dados informados."
        : null,
  };
}

const isDue = (c: ExtraConfig, month: number) => {
  if (!c.enabled || c.amount <= 0 || c.everyMonths <= 0) return false;
  if (month < c.startMonth) return false;
  if (c.untilMonth != null && month > c.untilMonth) return false;
  return (month - c.startMonth) % c.everyMonths === 0;
};

function buildSchedule(
  input: SimulationInput,
  withExtras: boolean,
  monthlyRate: number,
): ScheduleRow[] {
  const { principal, months, system } = input;
  const rows: ScheduleRow[] = [];
  if (principal <= 0 || months <= 0) return rows;

  const sacAmort = principal / months;
  const pricePmt =
    monthlyRate === 0
      ? principal / months
      : (principal * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -months));

  let balance = principal;

  for (let month = 1; month <= months && balance > 0.005; month++) {
    const openingBalance = balance;
    const interest = balance * monthlyRate;

    let amortization = system === "SAC" ? sacAmort : pricePmt - interest;
    if (amortization < 0) amortization = 0;
    if (amortization > balance) amortization = balance;
    const installment = amortization + interest;
    balance -= amortization;

    let manualExtra = 0;
    let fgtsExtra = 0;
    if (withExtras) {
      // Aportes recorrentes devidos no mês, somados ao aporte avulso.
      // O aporte avulso NUNCA cancela o FGTS (ou o manual) daquele mês.
      if (isDue(input.manual, month)) manualExtra = input.manual.amount;
      if (isDue(input.fgts, month)) fgtsExtra = input.fgts.amount;
      const override = input.overrides[month];
      if (override != null && Number.isFinite(override) && override > 0) {
        manualExtra += override;
      }
      manualExtra = Math.min(manualExtra, balance);
      fgtsExtra = Math.min(fgtsExtra, balance - manualExtra);
      balance -= manualExtra + fgtsExtra;
    }

    rows.push({
      month,
      openingBalance,
      interest,
      amortization,
      installment,
      manualExtra,
      fgtsExtra,
      extra: manualExtra + fgtsExtra,
      balance: balance < 0.005 ? 0 : balance,
    });
  }

  return rows;
}

export function simulate(input: SimulationInput): SimulationResult {
  // Aportes avulsos zerados ou negativos são descartados: digitar 0 limpa
  // o aporte avulso do mês em vez de mantê-lo (e de cancelar os recorrentes).
  const overrides: Record<number, number> = {};
  for (const [month, value] of Object.entries(input.overrides)) {
    if (Number.isFinite(value) && value > 0) overrides[Number(month)] = value;
  }
  const cleanInput: SimulationInput = { ...input, overrides };
  const monthlyRate = monthlyRateFromAnnual(input.annualRate);
  const baseline = buildSchedule(cleanInput, false, monthlyRate);
  const schedule = buildSchedule(cleanInput, true, monthlyRate);

  const sum = (rows: ScheduleRow[], key: keyof ScheduleRow) =>
    rows.reduce((acc, r) => acc + (r[key] as number), 0);

  const baseTotalInterest = sum(baseline, "interest");
  const baseTotalPaid = sum(baseline, "installment");
  const totalInterest = sum(schedule, "interest");
  const totalPaid = sum(schedule, "installment") + sum(schedule, "extra");
  const totalManual = sum(schedule, "manualExtra");
  const totalFgts = sum(schedule, "fgtsExtra");
  const interestSaved = baseTotalInterest - totalInterest;

  return {
    monthlyRate,
    baseline,
    schedule,
    baseTotalInterest,
    baseTotalPaid,
    totalInterest,
    totalPaid,
    interestSaved,
    interestSavedPct: baseTotalInterest > 0 ? (interestSaved / baseTotalInterest) * 100 : 0,
    totalPaidSavedPct: baseTotalPaid > 0 ? ((baseTotalPaid - totalPaid) / baseTotalPaid) * 100 : 0,
    totalManual,
    totalFgts,
    totalExtra: totalManual + totalFgts,
    newTerm: schedule.length,
    monthsSaved: baseline.length - schedule.length,
    firstInstallment: schedule[0]?.installment ?? 0,
    lastInstallment: schedule[schedule.length - 1]?.installment ?? 0,
  };
}

export const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 });

export const num = (v: number, digits = 2) =>
  v.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Componentes mensais além de amortização + juros (valores informados). */
export interface InstallmentCharges {
  mipMonthly?: number | null;
  dfiMonthly?: number | null;
  adminFeeMonthly?: number | null;
  /** TR mensal (decimal) para estimar a correção do saldo no 1º mês. */
  trMonthlyRate?: number | null;
}

/**
 * Decomposição da 1ª prestação: amortização, juros, seguros MIP/DFI, tarifa
 * e correção TR separados. Componente não informado entra como 0 no total e
 * é sinalizado em `unknownComponents` — o total é então parcial, nunca
 * apresentado como prestação completa da Caixa.
 */
export interface InstallmentBreakdown {
  amortization: number;
  interest: number;
  mip: number;
  dfi: number;
  adminFee: number;
  /** Correção estimada do saldo pela TR no 1º mês (informativa, fora do total). */
  trCorrection: number;
  /** amortização + juros + seguros/tarifa informados. */
  total: number;
  /** Nomes dos componentes não informados (total parcial). */
  unknownComponents: string[];
}

export function firstInstallmentBreakdown(input: {
  principal: number;
  annualRate: number;
  months: number;
  system: System;
  charges?: InstallmentCharges;
}): InstallmentBreakdown {
  const { principal, annualRate, months, system } = input;
  const charges = input.charges ?? {};
  const unknownComponents: string[] = [];
  if (charges.mipMonthly == null) unknownComponents.push("seguro MIP");
  if (charges.dfiMonthly == null) unknownComponents.push("seguro DFI");
  if (charges.adminFeeMonthly == null) unknownComponents.push("tarifa de administração");
  if (charges.trMonthlyRate == null) unknownComponents.push("correção pela TR");

  if (principal <= 0 || months <= 0) {
    return {
      amortization: 0,
      interest: 0,
      mip: 0,
      dfi: 0,
      adminFee: 0,
      trCorrection: 0,
      total: 0,
      unknownComponents,
    };
  }

  const monthlyRate = monthlyRateFromAnnual(annualRate);
  const trCorrection = principal * Math.max(0, charges.trMonthlyRate ?? 0);
  // Com TR informada, os juros do 1º mês incidem sobre o saldo corrigido
  // (aproximação documentada; a correção em si não é somada à prestação).
  const interest = (principal + trCorrection) * monthlyRate;
  const amortization =
    system === "SAC"
      ? principal / months
      : pricePayment(principal, months, monthlyRate) - principal * monthlyRate;
  const mip = Math.max(0, charges.mipMonthly ?? 0);
  const dfi = Math.max(0, charges.dfiMonthly ?? 0);
  const adminFee = Math.max(0, charges.adminFeeMonthly ?? 0);
  return {
    amortization,
    interest,
    mip,
    dfi,
    adminFee,
    trCorrection,
    total: amortization + interest + mip + dfi + adminFee,
    unknownComponents,
  };
}

/**
 * Fator da 1ª parcela (amortização + juros) por real financiado.
 * SAC: 1/meses + taxa mensal. PRICE: parcela fixa por real.
 * Usado para inverter a capacidade de renda em valor financiável.
 */
export function firstInstallmentFactor(annualRate: number, months: number, system: System): number {
  if (months <= 0) return 0;
  const monthlyRate = monthlyRateFromAnnual(annualRate);
  return system === "SAC" ? 1 / months + monthlyRate : pricePayment(1, months, monthlyRate);
}
