'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import type { PlatformAcademy } from '@shapeiro/contracts';
import { Button, StatusPill } from '@shapeiro/ui';
import { ptBR } from '../../i18n';
import { ShapeiroApiError } from '../../lib/api-client';
import { platformApi } from '../../lib/api-platform';

const copy = ptBR.platform;

export const money = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const day = (date: string) => date.split('-').reverse().join('/');
export const messageOf = (error: unknown) => (error instanceof ShapeiroApiError ? error.message : ptBR.errors.genericDescription);

export function SituationPill({ academy }: { academy: PlatformAcademy }) {
  if (academy.status === 'SUSPENDED') return <StatusPill tone="urgent">{copy.blocked}</StatusPill>;
  if (academy.standing === 'OVERDUE') return <StatusPill tone="warning">{copy.overdue}</StatusPill>;
  if (academy.owner?.status === 'INVITED') return <StatusPill tone="neutral">{copy.invited}</StatusPill>;
  return <StatusPill tone="positive">{copy.active}</StatusPill>;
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
  return { data, error, reload };
}

export function PlatformPage({ title, children }: { title: string; children: ReactNode }) {
  const router = useRouter();
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-4xl flex-col gap-5 px-4 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[28px] font-semibold text-[var(--shapeiro-ink)]">{title}</h1>
        <Button variant="ghost" size="sm" onClick={() => { void platformApi.logout().finally(() => router.replace('/plataforma/login')); }}>
          {copy.signOut}
        </Button>
      </header>
      {children}
    </main>
  );
}
