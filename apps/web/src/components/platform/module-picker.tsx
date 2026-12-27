'use client';

import { BASE_MODULES, OPTIONAL_MODULES, WHATSAPP_MODULE, type ModuleKey } from '@shapeiro/contracts';
import { LockIcon, Switch } from '@shapeiro/ui';
import { ptBR } from '../../i18n';
import { fillTemplate } from '../../lib/i18n-format';

const copy = ptBR.platform.form;

/** Os módulos que dá para ligar e desligar, com a base sempre inclusa no fim. O WhatsApp fica no contrato, porque tem preço. */
export function ModulePicker({ value, onChange, disabled }: { value: ModuleKey[]; onChange: (keys: ModuleKey[]) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-col gap-3" data-testid="module-picker">
      <ul className="flex flex-col divide-y divide-[var(--shapeiro-border)]">
        {OPTIONAL_MODULES.filter((m) => m.key !== WHATSAPP_MODULE).map((m) => {
          const on = value.includes(m.key);
          return (
            <li key={m.key} className="flex items-start justify-between gap-4 py-3.5 first:pt-1">
              <div className="min-w-0">
                <p className="text-[14.5px] font-semibold text-[var(--shapeiro-ink)]">{m.name}</p>
                <p className="mt-0.5 max-w-[60ch] text-[13px] leading-snug text-[var(--shapeiro-ink-muted)]">{m.description}</p>
              </div>
              <Switch checked={on} disabled={disabled} label={fillTemplate(copy.toggle, { name: m.name })}
                onCheckedChange={(next) => onChange(next ? [...value, m.key] : value.filter((k) => k !== m.key))} />
            </li>
          );
        })}
      </ul>
      <p className="flex items-start gap-2 text-[13px] text-[var(--shapeiro-ink-muted)]">
        <span className="mt-0.5 shrink-0"><LockIcon size={14} /></span>
        {fillTemplate(copy.base, { names: BASE_MODULES.map((m) => m.name).join(', ') })}
      </p>
    </div>
  );
}
