'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import type { InviteLink } from '@shapeiro/contracts';
import { Button, ConfirmDialog, StatusPill, SurfaceCard } from '@shapeiro/ui';
import { ptBR } from '../../i18n';
import { platformApi } from '../../lib/api-platform';
import { fillTemplate } from '../../lib/i18n-format';
import { InviteLinkCard } from '../admin/invite-link-card';
import { day, messageOf, money, PlatformPage, SituationPill, usePlatformData } from './platform-parts';

const copy = ptBR.platform;

export function AcademyDetailView({ id }: { id: string }) {
  const loader = useCallback(() => platformApi.detail(id), [id]);
  const { data, error, reload } = usePlatformData(loader);
  const [link, setLink] = useState<InviteLink | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const academy = data?.academy;

  async function run(action: () => Promise<unknown>) {
    setActionError(null);
    try {
      await action();
      await reload();
    } catch (e) {
      setActionError(messageOf(e));
    }
  }

  return (
    <PlatformPage title={academy?.name ?? copy.academies}>
      <Link href="/plataforma/academias" className="text-[13px] text-[var(--shapeiro-ink-muted)] underline">{copy.back}</Link>
      {(error ?? actionError) && <p role="alert" className="text-[var(--shapeiro-accent)]">{error ?? actionError}</p>}
      {link && <InviteLinkCard name={academy?.owner?.name ?? ''} invite={link} onClose={() => setLink(null)} />}

      {academy && (
        <SurfaceCard>
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[14px] text-[var(--shapeiro-ink)]">{academy.owner?.name} · {academy.owner?.email}</p>
              <SituationPill academy={academy} />
            </div>
            {academy.priceCents !== null && (
              <p className="text-[13px] text-[var(--shapeiro-ink-muted)]">
                {fillTemplate(copy.plan, { price: money(academy.priceCents), day: String(academy.dueDay), grace: String(academy.graceDays) })}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {academy.owner?.status === 'INVITED' && (
                <Button variant="secondary" size="sm" onClick={() => void run(async () => setLink(await platformApi.invite(id)))}>{copy.newLink}</Button>
              )}
              {academy.status === 'SUSPENDED'
                ? <Button variant="primary" size="sm" onClick={() => void run(() => platformApi.setBlocked(id, false))}>{copy.unblock}</Button>
                : <Button variant="secondary" size="sm" onClick={() => setConfirming(true)}>{copy.block}</Button>}
            </div>
          </div>
        </SurfaceCard>
      )}

      {data && (
        <SurfaceCard>
          <h2 className="mb-2 font-display text-[18px] font-semibold text-[var(--shapeiro-ink)]">{copy.invoices}</h2>
          {data.invoices.length === 0 && <p className="text-[14px] text-[var(--shapeiro-ink-muted)]">{copy.noInvoices}</p>}
          <ul className="flex flex-col divide-y divide-[var(--shapeiro-border)]">
            {data.invoices.map((invoice) => (
              <li key={invoice.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-[14px] text-[var(--shapeiro-ink)]">
                <span>{day(invoice.dueDate)} · {money(invoice.amountCents)}</span>
                {invoice.paidAt
                  ? <StatusPill tone="positive">{copy.paid}</StatusPill>
                  : <Button variant="secondary" size="sm" onClick={() => void run(() => platformApi.pay(invoice.id))}>{copy.markPaid}</Button>}
              </li>
            ))}
          </ul>
        </SurfaceCard>
      )}

      <ConfirmDialog open={confirming} title={copy.block} tone="danger" description={copy.blockWarning} confirmLabel={copy.block}
        onCancel={() => setConfirming(false)} onConfirm={() => { setConfirming(false); void run(() => platformApi.setBlocked(id, true)); }} />
    </PlatformPage>
  );
}
