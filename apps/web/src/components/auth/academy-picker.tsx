'use client';

import { useEffect, useState } from 'react';
import type { AcademyChoice, MyAcademiesResponse } from '@shapeiro/contracts';
import { ptBR } from '../../i18n';
import { authApi } from '../../lib/api';

/** Cartões de escolha, mostrados depois da senha quando a conta está em mais de uma academia. */
export function AcademyPicker({ organizations, disabled, onPick }: {
  organizations: AcademyChoice['organizations'];
  disabled: boolean;
  onPick: (academyId: string) => void;
}) {
  return (
    <ul className="flex flex-col gap-2" data-testid="academy-picker">
      {organizations.map((academy) => (
        <li key={academy.id}>
          <button type="button" disabled={disabled} onClick={() => onPick(academy.id)}
            className="w-full rounded-[var(--shapeiro-radius-card)] border border-[var(--shapeiro-border)] bg-[var(--shapeiro-card)] p-4 text-left text-[15px] font-semibold text-[var(--shapeiro-ink)] transition-[border-color,background-color] duration-150 hover:border-[var(--shapeiro-border-strong)] hover:bg-[var(--shapeiro-hover)] disabled:opacity-60">
            {academy.name}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Troca de academia no topo; só aparece para quem está em duas ou mais. */
export function AcademySwitcher() {
  const [items, setItems] = useState<MyAcademiesResponse['items']>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    authApi.myAcademies(controller.signal).then((response) => setItems(response.items)).catch(() => undefined);
    return () => controller.abort();
  }, []);

  if (items.length < 2) return null;

  return (
    <select aria-label={ptBR.academies.switchLabel} data-testid="academy-switcher"
      title={failed ? ptBR.academies.switchFailed : ptBR.academies.switchLabel}
      value={items.find((item) => item.current)?.id ?? ''}
      onChange={(event) => {
        setFailed(false);
        // Recarrega tudo: nada da academia anterior pode sobrar na memória.
        authApi.switchAcademy(event.target.value)
          .then(() => window.location.assign('/admin'))
          .catch(() => setFailed(true));
      }}
      className={`h-9 max-w-[11rem] rounded-full border bg-[var(--shapeiro-card)] px-3 text-[12px] font-medium text-[var(--shapeiro-ink)] ${failed ? 'border-[var(--shapeiro-accent)]' : 'border-[var(--shapeiro-border)]'}`}>
      {items.map((item) => (
        <option key={item.id} value={item.id}>{item.name}</option>
      ))}
    </select>
  );
}
