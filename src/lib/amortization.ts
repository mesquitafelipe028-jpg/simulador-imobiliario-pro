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
  /** month -> total extra payment that overrides recurring config for that month */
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
      const override = input.overrides[month];
      if (override != null) {
        manualExtra = Math.max(0, override);
      } else {
        if (isDue(input.manual, month)) manualExtra = input.manual.amount;
        if (isDue(input.fgts, month)) fgtsExtra = input.fgts.amount;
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
  const monthlyRate = monthlyRateFromAnnual(input.annualRate);
  const baseline = buildSchedule(input, false, monthlyRate);
  const schedule = buildSchedule(input, true, monthlyRate);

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
