'use client';

import { useState } from 'react';
import type { PlatformInvoice } from '@shapeiro/contracts';
import { Button, StatusPill, type StatusTone } from '@shapeiro/ui';
import { ptBR } from '../../i18n';
import { fillTemplate } from '../../lib/i18n-format';
import { day, dayOf, money } from './platform-parts';

const copy = ptBR.platform;
const TONE: Record<PlatformInvoice['state'], StatusTone> = { PAID: 'positive', OVERDUE: 'urgent', OPEN: 'neutral' };

/** Valor, data, situação e a ação de uma cobrança. */
export function InvoiceStatus({ invoice, alignEnd, onChange }: { invoice: PlatformInvoice; alignEnd?: boolean; onChange: (id: string, paid: boolean) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const paid = invoice.state === 'PAID';
  const act = () => { setBusy(true); void onChange(invoice.id, !paid).finally(() => setBusy(false)); };
  return (
    <div className={`flex flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-2 ${alignEnd ? 'sm:justify-end' : ''}`}>
      <span className={`text-[14px] ${alignEnd ? 'sm:text-right' : ''}`}>
        <span className="block font-medium tabular-nums">{money(invoice.amountCents)}</span>
        <span className="block text-[13px] tabular-nums text-[var(--shapeiro-ink-muted)]">
          {paid ? fillTemplate(copy.invoices.paidOn, { date: dayOf(invoice.paidAt!) }) : fillTemplate(invoice.state === 'OVERDUE' ? copy.invoices.wasDue : copy.invoices.due, { date: day(invoice.dueDate) })}
        </span>
      </span>
      <span className={`flex items-center justify-end gap-3 ${alignEnd ? 'sm:w-[260px]' : ''}`}>
        <StatusPill tone={TONE[invoice.state]}>{copy.invoiceStates[invoice.state]}</StatusPill>
        <Button variant={paid ? 'ghost' : 'secondary'} size="sm" loading={busy} onClick={act}>{paid ? copy.invoices.unpay : copy.invoices.pay}</Button>
      </span>
    </div>
  );
}
