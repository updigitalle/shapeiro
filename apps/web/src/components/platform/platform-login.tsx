'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Input, SurfaceCard } from '@shapeiro/ui';
import { ptBR } from '../../i18n';
import { platformApi } from '../../lib/api-platform';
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
      router.replace('/plataforma/academias');
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <SurfaceCard className="w-full max-w-sm">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <h1 className="font-display text-[22px] font-semibold text-[var(--shapeiro-ink)]">{copy.loginTitle}</h1>
          <Input label={copy.email} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Input label={copy.password} type="password" autoComplete="current-password" required value={password}
            onChange={(e) => setPassword(e.target.value)} error={error ?? undefined} />
          <Button type="submit" variant="primary" loading={busy}>{copy.signIn}</Button>
        </form>
      </SurfaceCard>
    </main>
  );
}
