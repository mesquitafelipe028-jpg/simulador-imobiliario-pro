import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { brl } from "@/lib/amortization";

const digitsToValue = (digits: string) => (digits === "" ? 0 : Number(digits) / 100);
const valueToDigits = (v: number) => String(Math.round((Number.isFinite(v) ? v : 0) * 100));

interface CurrencyInputProps {
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean | undefined;
  className?: string | undefined;
  placeholder?: string | undefined;
}

/** Text input with a pt-BR currency mask (cents-first typing, caret pinned to the end). */
export function CurrencyInput({
  value,
  onChange,
  disabled,
  className,
  placeholder,
}: CurrencyInputProps) {
  const [digits, setDigits] = useState(() => valueToDigits(value));
  const ref = useRef<HTMLInputElement>(null);
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current && digitsToValue(digits) !== value) setDigits(valueToDigits(value));
  }, [value, digits]);

  const text = brl(digitsToValue(digits));

  const handleChange = (raw: string) => {
    const next = raw.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 12);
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
      placeholder={placeholder}
      value={text}
      onFocus={() => (focused.current = true)}
      onBlur={() => {
        focused.current = false;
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
}

/** Text input that accepts comma or dot as decimal separator without resetting mid-typing. */
export function DecimalInput({ value, onChange, disabled, className }: DecimalInputProps) {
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
      value={text}
      onFocus={() => (focused.current = true)}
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
            className="min-h-11 font-medium tabular-nums"
          />
        ) : (
          <DecimalInput
            value={value}
            onChange={onChange}
            disabled={disabled}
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
