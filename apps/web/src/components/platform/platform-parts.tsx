'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { AcademySituation, PlatformAcademy } from '@shapeiro/contracts';
import { BuildingIcon, Button, ChartIcon, ChevronLeftIcon, LayersIcon, LogOutIcon, ReceiptIcon, SkeletonBlock, StatusPill, type StatusTone } from '@shapeiro/ui';
import { ptBR } from '../../i18n';
import { ShapeiroApiError } from '../../lib/api-client';
import { platformApi } from '../../lib/api-platform';
import { fillTemplate } from '../../lib/i18n-format';
import { ShapeiroMark } from '../brand/shapeiro-mark';
import { ThemeSwitch } from '../theme-switch';

const copy = ptBR.platform;

export const money = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
/** Para números grandes: sem os centavos quando são zero. */
export const moneyShort = (cents: number) => (cents / 100).toLocaleString('pt-BR', {
  style: 'currency', currency: 'BRL', minimumFractionDigits: cents % 100 ? 2 : 0 });
export const day = (date: string) => date.split('-').reverse().join('/');
export const dayOf = (instant: string) => new Date(instant).toLocaleDateString('pt-BR');
export const messageOf = (error: unknown) => (error instanceof ShapeiroApiError ? error.message : ptBR.errors.genericDescription);

/** "1.234,50" ou "1234.50" em centavos; null se não for um valor. */
export function toCents(value: string): number | null {
  const clean = value.trim().replace(/[R$\s]/g, '');
  const number = Number(clean.includes(',') ? clean.replace(/\./g, '').replace(',', '.') : clean);
  return clean && Number.isFinite(number) && number >= 0 ? Math.round(number * 100) : null;
}

/** "hoje", "ontem", "há 5 dias"; null para quem nunca entrou. */
export function ago(instant: string | null): string {
  if (!instant) return copy.never;
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((start(new Date(instant)) - start(new Date())) / 86_400_000);
  return new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' }).format(days, 'day');
}

const TONES: Record<AcademySituation, StatusTone> = { ACTIVE: 'positive', OVERDUE: 'warning', BLOCKED: 'urgent', PENDING: 'neutral', TRIAL: 'neutral' };

export function SituationPill({ academy }: { academy: Pick<PlatformAcademy, 'situation' | 'trialUntil'> }) {
  return (
    <StatusPill tone={TONES[academy.situation]}>
      {academy.situation === 'TRIAL' && academy.trialUntil ? fillTemplate(copy.trialUntil, { date: day(academy.trialUntil) }) : copy.situations[academy.situation]}
    </StatusPill>
  );
}

/** Carrega dados do painel; sem sessão do vendedor, manda para a entrada. */
export function usePlatformData<T>(loader: () => Promise<T>) {
  const router = useRouter();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try {
      setData(await loader());
      setError(null);
    } catch (e) {
      if (e instanceof ShapeiroApiError && e.statusCode === 401) router.replace('/plataforma/login');
      else setError(messageOf(e));
    }
  }, [loader, router]);
  useEffect(() => { void reload(); }, [reload]);
  return { data, setData, error, reload };
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] bg-[var(--shapeiro-accent-bg)] px-4 py-3 text-[14px] text-[var(--shapeiro-ink)]">
      <span>{message}</span>
      {onRetry && <Button variant="secondary" size="sm" onClick={onRetry}>{copy.retry}</Button>}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-4" role="status" aria-label={copy.loading}>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <SkeletonBlock key={i} className="h-[170px] rounded-[22px]" />)}</div>
      <SkeletonBlock className="h-[260px] rounded-[22px]" />
    </div>
  );
}

/** Botões de filtro com a contagem de cada grupo. */
export function FilterPills<T extends string>({ label, options, value, onChange }: {
  label: string; options: { key: T; label: string; count: number }[]; value: T; onChange: (key: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <button key={o.key} type="button" aria-pressed={on} onClick={() => onChange(o.key)} data-testid={`filter-${o.key}`}
            className={`inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-[13px] font-medium transition-colors ${on
              ? 'border-transparent bg-[var(--shapeiro-ink)] text-[var(--shapeiro-card)]'
              : 'border-[var(--shapeiro-border)] bg-[var(--shapeiro-card)] text-[var(--shapeiro-ink-soft)] hover:bg-[var(--shapeiro-hover)]'}`}>
            {o.label}<span className="tabular-nums opacity-70">{o.count}</span>
          </button>
        );
      })}
    </div>
  );
}

const NAV = [
  { href: '/plataforma', label: copy.nav.overview, icon: ChartIcon },
  { href: '/plataforma/academias', label: copy.nav.academies, icon: BuildingIcon },
  { href: '/plataforma/cobrancas', label: copy.nav.invoices, icon: ReceiptIcon },
  { href: '/plataforma/planos', label: copy.nav.plans, icon: LayersIcon },
];

/** Moldura do painel admin: o mesmo menu escuro da academia, com as áreas do vendedor. */
export function PlatformPage({ title, subtitle, back, actions, children }: {
  title: ReactNode; subtitle?: ReactNode; back?: { href: string; label: string }; actions?: ReactNode; children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const signOut = () => { void platformApi.logout().finally(() => router.replace('/plataforma/login')); };
  const isActive = (href: string) => (href === '/plataforma' ? pathname === href : pathname.startsWith(href));
  const rail = '[--shapeiro-brand:#a3bd5a] [--shapeiro-brand-on:#141b0c] bg-[var(--shapeiro-rail)] text-[var(--shapeiro-rail-ink)]';
  const links = (row: boolean) => NAV.map(({ href, label, icon: Icon }) => {
    const on = isActive(href);
    return (
      <Link key={href} href={href} aria-current={on ? 'page' : undefined}
        className={`relative flex min-h-[44px] items-center rounded-[12px] font-medium transition-colors ${row ? 'flex-auto justify-center gap-1.5 px-1.5 text-[13px]' : 'gap-2.5 px-3 text-[14.5px]'} ${on
          ? 'bg-[var(--shapeiro-rail-active)] text-[var(--shapeiro-rail-ink)]'
          : 'text-[var(--shapeiro-rail-muted)] hover:bg-[var(--shapeiro-rail-hover)] hover:text-[var(--shapeiro-rail-ink)]'}`}>
        <span className={`shrink-0 ${row ? 'max-[480px]:hidden' : ''} ${on ? 'text-[var(--shapeiro-brand)]' : ''}`}><Icon size={row ? 15 : 17} /></span>
        <span className="truncate">{label}</span>
      </Link>
    );
  });
  const brand = (
    <div className="flex min-w-0 items-center gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px] bg-[var(--shapeiro-rail-hover)] ring-1 ring-[var(--shapeiro-rail-line)]">
        <ShapeiroMark className="h-7 w-7" />
      </span>
      <div className="min-w-0">
        <p className="truncate font-display text-[18px] font-bold leading-tight">{ptBR.brand.name}</p>
        <p className="truncate text-[12px] text-[var(--shapeiro-rail-muted)]">{copy.panel}</p>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-[var(--shapeiro-paper)] text-[var(--shapeiro-ink)] lg:flex-row">
      <aside className="sticky top-0 hidden h-screen w-[252px] shrink-0 py-3 pl-3 lg:block">
        <div className={`${rail} flex h-full flex-col rounded-[24px] border border-[var(--shapeiro-rail-line)] px-2.5 py-3.5`}>
          <div className="px-2 pb-6 pt-1">{brand}</div>
          <nav aria-label={copy.nav.label} className="flex flex-1 flex-col gap-1">{links(false)}</nav>
          <div className="px-2 pb-3"><ThemeSwitch /></div>
          <button type="button" onClick={signOut} data-testid="platform-logout"
            className="flex min-h-[44px] items-center gap-2.5 rounded-[12px] px-3 text-[14px] font-medium text-[var(--shapeiro-rail-muted)] hover:bg-[var(--shapeiro-rail-hover)] hover:text-[var(--shapeiro-rail-ink)]">
            <LogOutIcon size={16} />{copy.signOut}
          </button>
        </div>
      </aside>

      <div className={`${rail} sticky top-0 z-30 flex flex-col gap-2 px-3 pb-2 pt-3 lg:hidden`}>
        <div className="flex items-center justify-between gap-3">
          {brand}
          <div className="flex shrink-0 items-center gap-1">
            <ThemeSwitch />
            <button type="button" onClick={signOut} aria-label={copy.signOut} title={copy.signOut}
              className="grid h-[44px] w-[44px] place-items-center rounded-full text-[var(--shapeiro-rail-muted)] hover:bg-[var(--shapeiro-rail-hover)]"><LogOutIcon size={17} /></button>
          </div>
        </div>
        <nav aria-label={copy.nav.label} className="flex gap-1">{links(true)}</nav>
      </div>

      <main className="mx-auto flex w-full min-w-0 max-w-[1280px] flex-1 flex-col gap-5 px-4 pb-12 pt-5 sm:px-6 lg:px-8 lg:pt-7">
        <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div className="min-w-0">
            {back && <Link href={back.href} className="inline-flex min-h-[32px] items-center gap-1 text-[13px] font-medium text-[var(--shapeiro-ink-muted)] underline-offset-4 hover:underline"><ChevronLeftIcon size={14} />{back.label}</Link>}
            <h1 className="font-display text-[30px] font-semibold leading-[1.1] tracking-[-0.015em] sm:text-[36px]">{title}</h1>
            {subtitle && <div className="mt-1.5 text-[14px] text-[var(--shapeiro-ink-muted)]">{subtitle}</div>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
        {children}
      </main>
    </div>
  );
}

/** Link com cara de botão principal. */
export function ButtonLink({ href, children, testId }: { href: string; children: ReactNode; testId?: string }) {
  return (
    <Link href={href} data-testid={testId}
      className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full bg-[var(--shapeiro-ink)] px-4 text-[13px] font-medium text-[var(--shapeiro-card)] transition-colors hover:bg-[var(--shapeiro-ink-soft)]">
      {children}
    </Link>
  );
}
