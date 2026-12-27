'use client';

import { useState } from 'react';
import Link from 'next/link';
import type { PlatformInvoice } from '@shapeiro/contracts';
import { SurfaceCard } from '@shapeiro/ui';
import { ptBR } from '../../i18n';
import { platformApi } from '../../lib/api-platform';
import { fillTemplate } from '../../lib/i18n-format';
import { InvoiceStatus } from './invoice-status';
import { ErrorNote, FilterPills, messageOf, money, PageSkeleton, PlatformPage, usePlatformData } from './platform-parts';

const copy = ptBR.platform;
const t = copy.invoices;
type Filter = PlatformInvoice['state'] | 'ALL';

export function InvoicesView() {
  const { data, error, reload } = usePlatformData(platformApi.invoices);
  const [chosen, setChosen] = useState<Filter | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const of = (key: Filter) => (data ?? []).filter((i) => key === 'ALL' || i.state === key);
  // Abre no que pede ação: vencidas, se houver; senão, as que vão vencer.
  const filter: Filter = chosen ?? (of('OVERDUE').length ? 'OVERDUE' : 'OPEN');
  const shown = filter === 'OPEN' || filter === 'OVERDUE' ? [...of(filter)].reverse() : of(filter);

  async function setPaid(id: string, paid: boolean) {
    setActionError(null);
    setChosen(filter);
    try {
      await platformApi.setPaid(id, paid);
      await reload();
    } catch (e) {
      setActionError(messageOf(e));
    }
  }

  return (
    <PlatformPage title={t.title}>
      {(error ?? actionError) && <ErrorNote message={(error ?? actionError)!} onRetry={error ? () => void reload() : undefined} />}
      {!data && !error && <PageSkeleton />}
      {data && (
        <>
          <FilterPills label={t.filterLabel} value={filter} onChange={setChosen} options={[
            ...(['OVERDUE', 'OPEN', 'PAID'] as const).map((key) => ({ key: key as Filter, label: t.filters[key], count: of(key).length })),
            { key: 'ALL' as Filter, label: copy.all, count: data.length }]} />
          <SurfaceCard>
            <p className="pb-2 text-[13px] text-[var(--shapeiro-ink-muted)]" data-testid="invoice-total">
              {shown.length ? fillTemplate(t.total, { count: shown.length, value: money(shown.reduce((sum, i) => sum + i.amountCents, 0)) }) : t.none}
            </p>
            <ul className="flex flex-col divide-y divide-[var(--shapeiro-border)]" data-testid="invoice-list">
              {shown.map((i) => (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                  <Link href={`/plataforma/academias/${i.academyId}`} className="min-w-0 flex-1 basis-[200px] truncate py-1 text-[15px] font-semibold hover:underline hover:underline-offset-4">{i.academyName}</Link>
                  <InvoiceStatus invoice={i} alignEnd onChange={setPaid} />
                </li>
              ))}
            </ul>
          </SurfaceCard>
        </>
      )}
    </PlatformPage>
  );
}
