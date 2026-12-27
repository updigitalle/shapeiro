'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Input, SurfaceCard } from '@shapeiro/ui';
import { ptBR } from '../../i18n';
import { platformApi } from '../../lib/api-platform';
import { ShapeiroMark } from '../brand/shapeiro-mark';
import { messageOf } from './platform-parts';

export function PlatformLogin() {
  const copy = ptBR.platform;
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await platformApi.login({ email, password });
      router.replace('/plataforma');
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-[var(--shapeiro-paper)] px-4 py-8">
      <div className="flex items-center gap-3 text-[var(--shapeiro-ink)]">
        <span className="grid h-11 w-11 place-items-center rounded-[14px] bg-[var(--shapeiro-rail)] text-[var(--shapeiro-rail-ink)]"><ShapeiroMark className="h-8 w-8" /></span>
        <span className="font-display text-[22px] font-bold">{ptBR.brand.name}</span>
      </div>
      <SurfaceCard className="w-full max-w-sm">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <h1 className="font-display text-[22px] font-semibold text-[var(--shapeiro-ink)]">{copy.loginTitle}</h1>
          <p className="-mt-3 text-[14px] text-[var(--shapeiro-ink-muted)]">{copy.loginHint}</p>
          <Input label={copy.email} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Input label={copy.password} type="password" autoComplete="current-password" required value={password}
            onChange={(e) => setPassword(e.target.value)} error={error ?? undefined} />
          <Button type="submit" variant="primary" loading={busy}>{copy.signIn}</Button>
        </form>
      </SurfaceCard>
    </main>
  );
}
