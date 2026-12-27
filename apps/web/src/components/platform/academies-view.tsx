'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ACADEMY_SITUATIONS, type AcademySituation, type InviteLink } from '@shapeiro/contracts';
import { Button, Drawer, Input, LockIcon, PlusIcon, SurfaceCard } from '@shapeiro/ui';
import { ptBR } from '../../i18n';
import { platformApi } from '../../lib/api-platform';
import { fillTemplate } from '../../lib/i18n-format';
import { InviteLinkCard } from '../admin/invite-link-card';
import { ago, ButtonLink, ErrorNote, FilterPills, messageOf, money, PageSkeleton, PlatformPage, SituationPill, usePlatformData } from './platform-parts';

const copy = ptBR.platform;
const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const GRID = 'lg:grid lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.3fr)_104px_120px_130px] lg:items-center lg:gap-4';

export function AcademiesView() {
  const { data, error, reload } = usePlatformData(platformApi.list);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<AcademySituation | 'ALL'>('ALL');
  const [resetting, setResetting] = useState(false);

  const found = (data ?? []).filter((a) => plain(`${a.name} ${a.owner?.name ?? ''} ${a.owner?.email ?? ''}`).includes(plain(query.trim())));
  const shown = found.filter((a) => filter === 'ALL' || a.situation === filter);
  const options = [{ key: 'ALL' as const, label: copy.all, count: found.length },
    ...[...ACADEMY_SITUATIONS].reverse().map((key) => ({ key, label: copy.situations[key], count: found.filter((a) => a.situation === key).length }))];

  return (
    <PlatformPage title={copy.academies} actions={<>
      <Button variant="secondary" leftIcon={<LockIcon size={14} />} onClick={() => setResetting(true)} data-testid="open-reset">{copy.resetTitle}</Button>
      <ButtonLink href="/plataforma/academias/nova" testId="new-academy-link"><PlusIcon size={15} />{copy.newAcademy}</ButtonLink>
    </>}>
      {error && <ErrorNote message={error} onRetry={() => void reload()} />}
      {!data && !error && <PageSkeleton />}
      {data && (
        <>
          <div className="flex flex-col gap-3">
            <div className="max-w-xl"><Input type="search" aria-label={copy.search} placeholder={copy.search} value={query} onChange={(e) => setQuery(e.target.value)} data-testid="academy-search" /></div>
            <FilterPills label={copy.filterLabel} options={options} value={filter} onChange={setFilter} />
          </div>
          <SurfaceCard>
            <div aria-hidden="true" className={`hidden border-b border-[var(--shapeiro-border)] pb-2.5 text-[12.5px] font-medium text-[var(--shapeiro-ink-muted)] ${GRID}`}>
              <span>{copy.columns.academy}</span><span>{copy.columns.situation}</span><span className="text-right">{copy.columns.members}</span>
              <span className="text-right">{copy.columns.price}</span><span className="text-right">{copy.columns.access}</span>
            </div>
            {shown.length === 0 && (
              <div className="flex flex-wrap items-center gap-3 py-4 text-[14px] text-[var(--shapeiro-ink-muted)]">
                <p>{data.length === 0 ? copy.overview.emptyText : copy.noMatch}</p>
                {data.length > 0 && <Button variant="secondary" size="sm" onClick={() => { setQuery(''); setFilter('ALL'); }}>{copy.clear}</Button>}
              </div>
            )}
            <ul className="flex flex-col divide-y divide-[var(--shapeiro-border)]" data-testid="academy-list">
              {shown.map((a) => (
                <li key={a.id}>
                  <Link href={`/plataforma/academias/${a.id}`} className={`group flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 py-3.5 ${GRID}`}>
                    <span className="min-w-0 max-lg:w-full">
                      <span className="block truncate text-[15px] font-semibold group-hover:underline group-hover:underline-offset-4">{a.name}</span>
                      <span className="block truncate text-[13px] text-[var(--shapeiro-ink-muted)]">{a.owner?.email}</span>
                    </span>
                    <span><SituationPill academy={a} /></span>
                    <span className="text-[14px] tabular-nums lg:text-right"><span className={a.memberLimit && a.activeMembers > a.memberLimit ? 'font-semibold text-[var(--shapeiro-accent)]' : ''}>{a.memberLimit ? fillTemplate(copy.membersOf, { active: a.activeMembers, limit: a.memberLimit }) : a.activeMembers}</span><span className="text-[13px] text-[var(--shapeiro-ink-muted)] lg:hidden"> {copy.columns.members.toLowerCase()}</span></span>
                    <span className="text-[14px] tabular-nums lg:text-right">{a.priceCents === null ? copy.noPlan : money(a.priceCents)}{a.plan && <span className="block truncate text-[13px] text-[var(--shapeiro-ink-muted)] max-lg:hidden">{a.plan.name}</span>}</span>
                    <span className="text-[13px] text-[var(--shapeiro-ink-muted)] max-lg:hidden lg:text-right">{ago(a.lastAccessAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </SurfaceCard>
        </>
      )}
      <ResetDrawer open={resetting} onClose={() => setResetting(false)} />
    </PlatformPage>
  );
}

function ResetDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<{ name: string; invite: InviteLink } | null>(null);
  const close = () => { setEmail(''); setError(null); setLink(null); onClose(); };

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setLink({ name: email, invite: await platformApi.resetLink(email) });
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Drawer open={open} title={copy.resetTitle} subtitle={copy.resetHint} onClose={close}>
      {link ? <InviteLinkCard name={link.name} invite={link.invite} onClose={close} /> : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Input label={copy.email} type="email" required autoComplete="off" value={email} error={error ?? undefined} onChange={(e) => setEmail(e.target.value)} />
          <div><Button type="submit" variant="primary" loading={busy}>{copy.resetButton}</Button></div>
        </form>
      )}
    </Drawer>
  );
}
