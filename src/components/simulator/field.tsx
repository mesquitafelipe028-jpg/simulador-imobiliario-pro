import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { brl } from "@/lib/amortization";

// Digitar o valor cheio em reais: 220000 vira R$ 220.000,00 (sem mascara de centavos).
const digitsToValue = (digits: string) => (digits === "" ? 0 : Number(digits));
const valueToDigits = (v: number) => String(Math.round(Number.isFinite(v) ? v : 0));

interface CurrencyInputProps {
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean | undefined;
  className?: string | undefined;
  placeholder?: string | undefined;
  /** Mostra o campo em branco (com placeholder) quando o valor e zero. */
  emptyWhenZero?: boolean | undefined;
}

/**
 * Campo de moeda em reais inteiros.
 * Ao editar, mostra só o inteiro agrupado (sem ",00"): reler o texto formatado
 * com centavos multiplicaria o valor a cada tecla. Fora da edição, mostra R$ com centavos.
 * Ao focar, seleciona tudo para digitar o valor novo por cima do exemplo.
 */
export function CurrencyInput({
  value,
  onChange,
  disabled,
  className,
  placeholder,
  emptyWhenZero,
}: CurrencyInputProps) {
  const [digits, setDigits] = useState(() => valueToDigits(value));
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing && digitsToValue(digits) !== value) setDigits(valueToDigits(value));
  }, [value, digits, editing]);

  const grouped = digits === "" ? "" : Number(digits).toLocaleString("pt-BR");
  const text = editing
    ? grouped === ""
      ? ""
      : `R$ ${grouped}`
    : emptyWhenZero && digitsToValue(digits) === 0
      ? ""
      : brl(digitsToValue(digits));

  const handleChange = (raw: string) => {
    const next = raw.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 9);
    setDigits(next);
    onChange(digitsToValue(next));
    requestAnimationFrame(() => {
      const el = ref.current;
      if (el) el.setSelectionRange(el.value.length, el.value.length);
    });
  };

  return (
    <Input
      ref={ref}
      type="text"
      inputMode="numeric"
      disabled={disabled}
      placeholder={placeholder ?? (emptyWhenZero ? "R$ 0,00" : "R$ 0")}
      value={text}
      onFocus={(e) => {
        setEditing(true);
        const el = e.currentTarget;
        requestAnimationFrame(() => el.select());
      }}
      onBlur={() => {
        setEditing(false);
        setDigits(valueToDigits(value));
      }}
      onChange={(e) => handleChange(e.target.value)}
      className={className}
    />
  );
}

/** Parse a pt-BR typed number ("4,5" / "1.234,5") into a JS number. */
const parseLocaleNumber = (raw: string): number | null => {
  const cleaned = raw.replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
  if (cleaned === "" || cleaned === "-") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
};

const formatLocaleNumber = (v: number) =>
  Number.isFinite(v) ? String(v).replace(".", ",") : "";

interface DecimalInputProps {
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean | undefined;
  className?: string | undefined;
  emptyWhenZero?: boolean | undefined;
}

/** Text input that accepts comma or dot as decimal separator without resetting mid-typing. */
export function DecimalInput({ value, onChange, disabled, className, emptyWhenZero }: DecimalInputProps) {
  const [text, setText] = useState(() => formatLocaleNumber(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current && parseLocaleNumber(text) !== value) setText(formatLocaleNumber(value));
  }, [value, text]);

  return (
    <Input
      type="text"
      inputMode="decimal"
      disabled={disabled}
      placeholder={emptyWhenZero ? "0" : undefined}
      value={emptyWhenZero && value === 0 && !focused.current ? "" : text}
      onFocus={(e) => {
        focused.current = true;
        const el = e.currentTarget;
        requestAnimationFrame(() => el.select());
      }}
      onBlur={() => {
        focused.current = false;
        setText(formatLocaleNumber(value));
      }}
      onChange={(e) => {
        const raw = e.target.value.replace(/[^\d.,-]/g, "");
        setText(raw);
        const parsed = parseLocaleNumber(raw);
        if (parsed != null) onChange(parsed);
      }}
      className={className}
    />
  );
}

interface NumberFieldProps {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
  suffix?: string;
  min?: number;
  disabled?: boolean;
  /** Render with a pt-BR currency mask (R$ 1.234,56). */
  currency?: boolean;
  /** Campo em branco quando zero (referencias opcionais, nao valor calculado). */
  emptyWhenZero?: boolean;
}

export function NumberField({
  label,
  value,
  onChange,
  step = 1,
  suffix,
  min = 0,
  disabled,
  currency,
  emptyWhenZero,
}: NumberFieldProps) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </Label>
      <div className="relative">
        {currency ? (
          <CurrencyInput
            value={value}
            onChange={onChange}
            disabled={disabled}
            emptyWhenZero={emptyWhenZero}
            className="min-h-11 font-medium tabular-nums"
          />
        ) : (
          <DecimalInput
            value={value}
            onChange={onChange}
            disabled={disabled}
            emptyWhenZero={emptyWhenZero}
            className="min-h-11 font-medium tabular-nums"
          />
        )}
        {suffix ? (
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
            {suffix}
          </span>
        ) : null}
      </div>
    </div>
  );
}
