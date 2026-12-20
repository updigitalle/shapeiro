'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import type { InviteLink } from '@shapeiro/contracts';
import { Button, Input, SurfaceCard } from '@shapeiro/ui';
import { ptBR } from '../../i18n';
import { platformApi } from '../../lib/api-platform';
import { InviteLinkCard } from '../admin/invite-link-card';
import { messageOf, money, PlatformPage, SituationPill, usePlatformData } from './platform-parts';

const copy = ptBR.platform;
const EMPTY = { name: '', ownerName: '', ownerEmail: '', price: '', dueDay: '10' };

/** "1.234,50" ou "1234.50" em centavos; null se não for um valor. */
function toCents(value: string): number | null {
  const clean = value.trim().replace(/[R$\s]/g, '');
  const number = Number(clean.includes(',') ? clean.replace(/\./g, '').replace(',', '.') : clean);
  return clean && Number.isFinite(number) && number >= 0 ? Math.round(number * 100) : null;
}

export function AcademiesView() {
  const { data, error, reload } = usePlatformData(platformApi.list);
  const [form, setForm] = useState(EMPTY);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<{ name: string; invite: InviteLink } | null>(null);
  const [resetEmail, setResetEmail] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);

  const field = (key: keyof typeof EMPTY) => ({
    value: form[key], required: true, onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value })),
  });

  async function create(event: FormEvent) {
    event.preventDefault();
    const priceCents = toCents(form.price);
    if (priceCents === null) return setFormError(copy.invalidPrice);
    setBusy(true);
    setFormError(null);
    try {
      const created = await platformApi.create({ name: form.name, ownerName: form.ownerName, ownerEmail: form.ownerEmail,
        priceCents, dueDay: Number(form.dueDay), graceDays: 7 });
      setLink({ name: form.ownerName, invite: created.invite });
      setForm(EMPTY);
      await reload();
    } catch (e) {
      setFormError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  async function reset(event: FormEvent) {
    event.preventDefault();
    setResetError(null);
    try {
      setLink({ name: resetEmail, invite: await platformApi.resetLink(resetEmail) });
      setResetEmail('');
    } catch (e) {
      setResetError(messageOf(e));
    }
  }

  return (
    <PlatformPage title={copy.academies}>
      {link && <InviteLinkCard name={link.name} invite={link.invite} onClose={() => setLink(null)} />}
      {error && <p role="alert" className="text-[var(--shapeiro-accent)]">{error}</p>}

      <SurfaceCard>
        {data?.length === 0 && <p className="text-[14px] text-[var(--shapeiro-ink-muted)]">{copy.empty}</p>}
        <ul className="flex flex-col divide-y divide-[var(--shapeiro-border)]">
          {data?.map((academy) => (
            <li key={academy.id}>
              <Link href={`/plataforma/academias/${academy.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <span className="flex flex-col">
                  <span className="font-medium text-[var(--shapeiro-ink)]">{academy.name}</span>
                  <span className="text-[13px] text-[var(--shapeiro-ink-muted)]">{academy.owner?.email}</span>
                </span>
                <span className="flex items-center gap-3">
                  {academy.priceCents !== null && <span className="text-[13px] text-[var(--shapeiro-ink-soft)]">{money(academy.priceCents)}</span>}
                  <SituationPill academy={academy} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </SurfaceCard>

      <SurfaceCard>
        <form onSubmit={create} className="grid gap-3 sm:grid-cols-2" data-testid="new-academy">
          <h2 className="font-display text-[18px] font-semibold text-[var(--shapeiro-ink)] sm:col-span-2">{copy.newAcademy}</h2>
          <Input label={copy.academyName} {...field('name')} />
          <Input label={copy.ownerName} {...field('ownerName')} />
          <Input label={copy.ownerEmail} type="email" {...field('ownerEmail')} />
          <Input label={copy.price} inputMode="decimal" {...field('price')} />
          <Input label={copy.dueDay} type="number" min={1} max={28} {...field('dueDay')} error={formError ?? undefined} />
          <div className="self-end"><Button type="submit" variant="primary" loading={busy}>{copy.create}</Button></div>
        </form>
      </SurfaceCard>

      <SurfaceCard>
        <form onSubmit={reset} className="flex flex-wrap items-end gap-3">
          <div className="min-w-[240px] flex-1">
            <Input label={copy.resetTitle} type="email" required value={resetEmail} hint={copy.resetHint}
              error={resetError ?? undefined} onChange={(e) => setResetEmail(e.target.value)} />
          </div>
          <Button type="submit" variant="secondary">{copy.resetButton}</Button>
        </form>
      </SurfaceCard>
    </PlatformPage>
  );
}
