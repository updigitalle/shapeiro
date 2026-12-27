'use client';

import { useState } from 'react';
import Link from 'next/link';
import { MODULE_CATALOG, type PlatformOverview } from '@shapeiro/contracts';
import { BarbellBar, CardHeading, ConfirmDialog, EmptyState, PlateBars, PlusIcon, STAT_NUMBER, StatTile, SurfaceCard } from '@shapeiro/ui';
import { ptBR } from '../../i18n';
import { platformApi } from '../../lib/api-platform';
import { fillTemplate } from '../../lib/i18n-format';
import { LimitActions } from './limit-actions';
import { ButtonLink, day, ErrorNote, messageOf, money, moneyShort, PageSkeleton, PlatformPage, usePlatformData } from './platform-parts';

const copy = ptBR.platform;
const t = copy.overview;

const monthDate = (month: string) => new Date(`${month}-15T12:00:00`);
const monthShort = (month: string) => monthDate(month).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
const monthName = (month: string) => monthDate(month).toLocaleDateString('pt-BR', { month: 'long' });
const compact = (cents: number) => (cents === 0 ? 'R$ 0' : (cents / 100).toLocaleString('pt-BR', {
  style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1 }));

export function OverviewView() {
  const { data, error, reload } = usePlatformData(platformApi.overview);
  const today = data && new Date(`${data.today}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <PlatformPage title={copy.nav.overview} subtitle={today && today.charAt(0).toUpperCase() + today.slice(1)}
      actions={<ButtonLink href="/plataforma/academias/nova" testId="new-academy-link"><PlusIcon size={15} />{copy.newAcademy}</ButtonLink>}>
      {error && <ErrorNote message={error} onRetry={() => void reload()} />}
      {!data && !error && <PageSkeleton />}
      {data && (data.academies.total === 0
        ? <SurfaceCard><EmptyState title={t.emptyTitle} description={t.emptyText} /></SurfaceCard>
        : <Overview data={data} onChanged={reload} />)}
    </PlatformPage>
  );
}

function Overview({ data, onChanged }: { data: PlatformOverview; onChanged: () => Promise<void> }) {
  const current = data.months[data.months.length - 1]!;
  const { academies: a } = data;
  const late = data.overdueInvoices > 0;
  return (
    <>
      <section className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4" aria-label={copy.nav.overview}>
        <StatTile tint="dark" art="plate" label={t.recurring} value={moneyShort(data.recurringCents)} hint={t.recurringHint} testId="kpi-recurring" />
        <StatTile tint="brand" art="kettlebell" label={fillTemplate(t.received, { month: monthName(current.month) })} value={moneyShort(data.receivedMonthCents)}
          hint={fillTemplate(t.receivedHint, { value: moneyShort(data.receivedLastMonthCents) })} testId="kpi-received" />
        <StatTile tint={late ? 'rose' : 'plain'} art="stopwatch" label={t.overdue} value={moneyShort(data.overdueCents)}
          hint={late ? fillTemplate(t.overdueHint, { count: data.overdueInvoices }) : t.overdueNone} testId="kpi-overdue" />
        <StatTile tint="plain" art="cableTower" label={t.academies} value={a.active} hint={fillTemplate(a.trial ? t.academiesTrial : t.academiesHint, { total: a.total, trial: a.trial })} testId="kpi-academies" />
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <SurfaceCard className="min-w-0"><Received data={data} /></SurfaceCard>
        <SurfaceCard className="min-w-0"><Attention data={data} onChanged={onChanged} /></SurfaceCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SurfaceCard className="min-w-0"><Usage data={data} /></SurfaceCard>
        <SurfaceCard className="min-w-0">
          <CardHeading title={t.modules} hint={t.modulesHint} />
          <ul className="mt-4 flex flex-col gap-3.5">
            {data.modules.map((m) => (
              <li key={m.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[150px_minmax(0,1fr)_56px]">
                <span className="truncate text-[14px] font-medium">{MODULE_CATALOG.find((c) => c.key === m.key)?.name}</span>
                <BarbellBar size="sm" percent={a.total ? (m.academies / a.total) * 100 : 0} className="max-sm:order-3 max-sm:col-span-2" />
                <span className="text-right text-[13px] tabular-nums text-[var(--shapeiro-ink-soft)]">{fillTemplate(t.modulesRow, { count: m.academies, total: a.total })}</span>
              </li>
            ))}
          </ul>
        </SurfaceCard>
      </div>

      <SurfaceCard>
        <CardHeading title={t.upcoming} action={<Link href="/plataforma/cobrancas" className="inline-flex min-h-[32px] items-center text-[13px] font-medium underline underline-offset-4">{copy.nav.invoices}</Link>} />
        {data.upcoming.length === 0 && <p className="mt-3 text-[14px] text-[var(--shapeiro-ink-muted)]">{t.upcomingNone}</p>}
        <ul className="mt-2 flex flex-col divide-y divide-[var(--shapeiro-border)]">
          {data.upcoming.map((i) => (
            <li key={i.id}>
              <Link href={`/plataforma/academias/${i.academyId}`} className="grid min-h-[48px] grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 py-2 text-[14px] hover:underline hover:underline-offset-4">
                <span className="truncate font-medium">{i.academyName}</span>
                <span className="tabular-nums text-[var(--shapeiro-ink-muted)]">{day(i.dueDate)}</span>
                <span className="text-right tabular-nums">{money(i.amountCents)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </SurfaceCard>
    </>
  );
}

function Received({ data }: { data: PlatformOverview }) {
  const values = data.months.map((m) => m.receivedCents);
  const summary = data.months.map((m) => `${monthName(m.month)}: ${money(m.receivedCents)}`).join('; ');
  return (
    <>
      <CardHeading title={t.chart} hint={t.chartHint} />
      {values.some((v) => v > 0)
        // No celular cabem 6 meses com folga; a tabela tem os 12.
        ? [6, 12].map((count) => (
          <div key={count} className={`mt-5 ${count === 6 ? 'sm:hidden' : 'max-sm:hidden'}`}>
            <PlateBars values={values.slice(-count)} labels={data.months.slice(-count).map((m) => monthShort(m.month))} highlight={count - 1}
              format={compact} height={170} ariaLabel={`${t.chart}. ${summary}`} testId={`received-chart-${count}`} />
          </div>
        ))
        : <p className="grid min-h-[170px] max-w-[46ch] content-center text-[14px] text-[var(--shapeiro-ink-muted)]">{t.chartEmpty}</p>}
      <details className="mt-4 text-[13px]">
        <summary className="inline-flex min-h-[32px] cursor-pointer items-center font-medium text-[var(--shapeiro-ink-soft)]">{copy.table}</summary>
        <table className="mt-2 w-full text-left tabular-nums">
          <thead className="text-[var(--shapeiro-ink-muted)]"><tr>
            <th className="py-1.5 font-medium">{t.month}</th><th className="py-1.5 text-right font-medium">{t.receivedColumn}</th>
            <th className="py-1.5 text-right font-medium">{t.newColumn}</th><th className="hidden py-1.5 text-right font-medium sm:table-cell">{t.totalColumn}</th>
          </tr></thead>
          <tbody className="divide-y divide-[var(--shapeiro-border)]">
            {[...data.months].reverse().map((m) => (
              <tr key={m.month}><td className="py-1.5">{monthShort(m.month)} {m.month.slice(0, 4)}</td><td className="py-1.5 text-right">{money(m.receivedCents)}</td>
                <td className="py-1.5 text-right">{m.newAcademies}</td><td className="hidden py-1.5 text-right sm:table-cell">{m.academies}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

function reasonText({ reason, days, members }: PlatformOverview['attention'][number]): string {
  if (members) return fillTemplate(t.reasons.OVER_LIMIT, members);
  if (reason === 'TRIAL_ENDING' && days === 0) return t.reasons.TRIAL_TODAY;
  if (reason === 'PENDING' && days === 0) return t.reasons.PENDING_TODAY;
  if (reason === 'BLOCKED' && days) return `${t.reasons.BLOCKED}, ${fillTemplate(t.reasons.OVERDUE, { days })}`;
  return fillTemplate(t.reasons[reason], { days: days ?? 0 });
}

function Attention({ data, onChanged }: { data: PlatformOverview; onChanged: () => Promise<void> }) {
  const [blocking, setBlocking] = useState<{ academyId: string; name: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function block(id: string) {
    setBlocking(null);
    setError(null);
    try {
      await platformApi.setBlocked(id, true);
      await onChanged();
    } catch (e) {
      setError(messageOf(e));
    }
  }
  return (
    <>
      <CardHeading title={t.attention} />
      {error && <ErrorNote message={error} />}
      {data.attention.length === 0 && <p className="mt-3 text-[14px] text-[var(--shapeiro-ink-muted)]">{t.attentionNone}</p>}
      <ul className="shapeiro-scroll mt-2 flex max-h-[326px] flex-col divide-y divide-[var(--shapeiro-border)] overflow-y-auto" data-testid="attention">
        {data.attention.map((item) => {
          const grave = item.reason === 'BLOCKED' || item.reason === 'OVERDUE' || item.reason === 'OVER_LIMIT';
          return (
            <li key={`${item.academyId}|${item.reason}`}>
              <Link href={`/plataforma/academias/${item.academyId}`} className="group flex min-h-[56px] items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-semibold group-hover:underline group-hover:underline-offset-4">{item.name}</span>
                  <span className={`block text-[13px] ${grave ? 'text-[var(--shapeiro-accent)]' : 'text-[var(--shapeiro-ink-muted)]'}`}>{reasonText(item)}</span>
                </span>
                {item.amountCents !== null && <span className="shrink-0 text-[14px] font-medium tabular-nums">{money(item.amountCents)}</span>}
              </Link>
              {item.members && (
                <div className="pb-3">
                  <LimitActions academy={item.name} members={item.members} contact={item.contact} planHref={`/plataforma/academias/${item.academyId}#contrato`}
                    onBlock={() => setBlocking(item)} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <ConfirmDialog open={blocking !== null} title={fillTemplate(t.blockTitle, { name: blocking?.name ?? '' })} tone="danger" description={copy.detail.blockWarning}
        confirmLabel={copy.detail.block} onCancel={() => setBlocking(null)} onConfirm={() => void block(blocking!.academyId)} />
    </>
  );
}

function Usage({ data }: { data: PlatformOverview }) {
  const top = Math.max(1, ...data.ranking.map((r) => r.activeMembers));
  const numbers = [[t.activeMembers, data.members.active], [t.appMembers, data.members.app], [t.checkIns, data.checkIns30d]] as const;
  return (
    <>
      <CardHeading title={t.use} />
      <dl className="mt-4 grid grid-cols-3 gap-3">
        {numbers.map(([label, value]) => (
          <div key={label} className="flex min-w-0 flex-col-reverse justify-end gap-1">
            <dt className="text-[12.5px] leading-snug text-[var(--shapeiro-ink-muted)]">{label}</dt>
            <dd className={`${STAT_NUMBER} text-[32px]`}>{value.toLocaleString('pt-BR')}</dd>
          </div>
        ))}
      </dl>
      <h3 className="mb-1 mt-6 text-[14px] font-semibold">{t.ranking}</h3>
      <ol className="flex flex-col">
        {data.ranking.map((r) => (
          <li key={r.academyId}>
            <Link href={`/plataforma/academias/${r.academyId}`} className="group flex min-h-[44px] flex-col justify-center gap-1.5 py-2">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="min-w-0 truncate text-[14px] font-medium group-hover:underline group-hover:underline-offset-4">{r.name}</span>
                <span className="text-[12.5px] tabular-nums text-[var(--shapeiro-ink-muted)]">{fillTemplate(t.rankingRow, { members: r.activeMembers, entries: r.checkIns30d, entriesText: r.checkIns30d.toLocaleString('pt-BR') })}</span>
              </span>
              <span aria-hidden="true" className="h-[6px] overflow-hidden rounded-full bg-[var(--shapeiro-track)]">
                <span className="block h-full rounded-full bg-[var(--shapeiro-series-1)]" style={{ width: `${(r.activeMembers / top) * 100}%` }} />
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </>
  );
}
