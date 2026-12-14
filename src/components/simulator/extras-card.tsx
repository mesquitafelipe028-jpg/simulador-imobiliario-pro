import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { NumberField } from "./field";
import type { ExtraConfig } from "@/lib/amortization";

interface ExtrasCardProps {
  title: string;
  hint: string;
  icon: React.ReactNode;
  config: ExtraConfig;
  onChange: (c: ExtraConfig) => void;
}

export function ExtrasCard({ title, hint, icon, config, onChange }: ExtrasCardProps) {
  const set = <K extends keyof ExtraConfig>(key: K, value: ExtraConfig[K]) =>
    onChange({ ...config, [key]: value });
  const limited = config.untilMonth != null;

  return (
    <div className="card-elevated min-w-0 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 shrink-0 rounded-md bg-primary-soft p-2 text-primary">
            {icon}
          </span>
          <div>
            <h3 className="font-display text-sm font-semibold">{title}</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
          </div>
        </div>
        <Switch checked={config.enabled} onCheckedChange={(v) => set("enabled", v)} />
      </div>

      <div
        className={`mt-4 grid gap-4 sm:grid-cols-2 ${config.enabled ? "" : "pointer-events-none opacity-45"}`}
      >
        <NumberField
          label="Valor do aporte"
          value={config.amount}
          onChange={(v) => set("amount", v)}
          currency
          emptyWhenZero
        />
        <NumberField
          label="A cada"
          value={config.everyMonths}
          onChange={(v) => set("everyMonths", Math.max(1, Math.round(v)))}
          suffix="meses"
          min={1}
        />
        <NumberField
          label="1º aporte no mês"
          value={config.startMonth}
          onChange={(v) => set("startMonth", Math.max(1, Math.round(v)))}
          min={1}
        />
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Limitar até o mês
            </Label>
            <Switch
              checked={limited}
              onCheckedChange={(v) => set("untilMonth", v ? config.startMonth + 60 : null)}
            />
          </div>
          <NumberField
            label=""
            value={config.untilMonth ?? 0}
            onChange={(v) => set("untilMonth", Math.max(1, Math.round(v)))}
            disabled={!limited}
            min={1}
            emptyWhenZero
          />
        </div>
      </div>
    </div>
  );
}
