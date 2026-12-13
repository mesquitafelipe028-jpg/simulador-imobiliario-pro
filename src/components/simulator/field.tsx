import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { brl } from "@/lib/amortization";
import { currencyEditingText, currencyTypingState, parseDecimalText } from "@/lib/currency-input";

interface CurrencyInputProps {
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean | undefined;
  className?: string | undefined;
  placeholder?: string | undefined;
  /** Mostra o campo em branco (com placeholder) quando o valor é zero. */
  emptyWhenZero?: boolean | undefined;
}

/**
 * Campo de moeda em reais COM centavos (formato brasileiro: 1.234,56).
 * A vírgula é o separador decimal e o ponto é milhar; colar "R$ 1.234,56"
 * também funciona. Reler o texto formatado devolve o mesmo valor, sem
 * multiplicar a cada tecla. Ao focar, seleciona tudo para digitar por cima.
 */
export function CurrencyInput({
  value,
  onChange,
  disabled,
  className,
  placeholder,
  emptyWhenZero,
}: CurrencyInputProps) {
  const [text, setText] = useState(() => currencyEditingText(value));
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) setText(currencyEditingText(value));
  }, [value, editing]);

  const display = editing ? text : emptyWhenZero && value === 0 ? "" : brl(value);

  const handleChange = (raw: string) => {
    const next = currencyTypingState(raw);
    setText(next.text);
    onChange(next.value);
    requestAnimationFrame(() => {
      const el = ref.current;
      if (el) el.setSelectionRange(el.value.length, el.value.length);
    });
  };

  return (
    <Input
      ref={ref}
      type="text"
      inputMode="decimal"
      disabled={disabled}
      placeholder={placeholder ?? "R$ 0,00"}
      value={display}
      onFocus={(e) => {
        setEditing(true);
        setText(currencyEditingText(value));
        const el = e.currentTarget;
        requestAnimationFrame(() => el.select());
      }}
      onBlur={() => {
        setEditing(false);
        setText(currencyEditingText(value));
      }}
      onChange={(e) => handleChange(e.target.value)}
      className={className}
    />
  );
}

const formatLocaleNumber = (v: number) =>
  Number.isFinite(v) && v !== 0 ? String(v).replace(".", ",") : "";

interface DecimalInputProps {
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean | undefined;
  className?: string | undefined;
  emptyWhenZero?: boolean | undefined;
  placeholder?: string | undefined;
}

/** Campo decimal pt-BR: aceita vírgula ou ponto, e apagar limpa o valor. */
export function DecimalInput({
  value,
  onChange,
  disabled,
  className,
  emptyWhenZero,
  placeholder,
}: DecimalInputProps) {
  const [text, setText] = useState(() => formatLocaleNumber(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused && parseDecimalText(text) !== value) setText(formatLocaleNumber(value));
  }, [value, text, focused]);

  return (
    <Input
      type="text"
      inputMode="decimal"
      disabled={disabled}
      placeholder={placeholder ?? (emptyWhenZero ? "0" : undefined)}
      value={emptyWhenZero && value === 0 && !focused ? "" : text}
      onFocus={(e) => {
        setFocused(true);
        const el = e.currentTarget;
        requestAnimationFrame(() => el.select());
      }}
      onBlur={() => {
        setFocused(false);
        setText(formatLocaleNumber(value));
      }}
      onChange={(e) => {
        const raw = e.target.value.replace(/[^\d.,-]/g, "");
        setText(raw);
        const parsed = parseDecimalText(raw);
        // Apagar o campo limpa o valor (volta a zero/em branco).
        onChange(parsed ?? 0);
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
  /** Campo em branco quando zero (sem valor de exemplo fingindo ser dado). */
  emptyWhenZero?: boolean;
  placeholder?: string;
}

export function NumberField({
  label,
  value,
  onChange,
  suffix,
  disabled,
  currency,
  emptyWhenZero,
  placeholder,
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
            placeholder={placeholder}
            className="min-h-11 font-medium tabular-nums"
          />
        ) : (
          <DecimalInput
            value={value}
            onChange={onChange}
            disabled={disabled}
            emptyWhenZero={emptyWhenZero}
            placeholder={placeholder}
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
