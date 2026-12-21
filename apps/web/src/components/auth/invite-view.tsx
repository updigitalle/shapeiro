'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { InviteInfo } from '@shapeiro/contracts';
import { Button, InnerCard, Input } from '@shapeiro/ui';
import { ptBR } from '../../i18n';
import { invitesApi } from '../../lib/api';
import { fillTemplate } from '../../lib/i18n-format';

export function InviteView({ token }: { token: string }) {
  const copy = ptBR.invite;
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const message = (err: unknown) => (err instanceof Error ? err.message : ptBR.errors.genericDescription);

  useEffect(() => {
    const controller = new AbortController();
    invitesApi.info(token, controller.signal).then(setInfo)
      .catch((err) => { if (!controller.signal.aborted) setError(message(err)); });
    return () => controller.abort();
  }, [token]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    invitesApi.accept(token, password)
      .then(() => setDone(true))
      .catch((err) => setError(message(err)))
      .finally(() => setBusy(false));
  };

  return (
    <main className="grid min-h-screen place-items-center bg-[var(--shapeiro-paper)] px-4">
      <InnerCard className="flex w-full max-w-[420px] flex-col gap-4 p-7">
        {info && (
          <h1 className="font-display text-[24px] font-semibold text-[var(--shapeiro-ink)]">
            {fillTemplate(copy.title, { organization: info.organizationName })}
          </h1>
        )}
        {error && <p role="alert" className="text-[13px] text-[var(--shapeiro-accent)]">{error}</p>}
        {done ? (
          <>
            <p className="text-[14px] text-[var(--shapeiro-ink)]">{copy.done}</p>
            <Link href="/login" className="text-[14px] font-semibold text-[var(--shapeiro-brand-ink)] underline">{copy.toLogin}</Link>
          </>
        ) : info && (
          <form onSubmit={submit} className="flex flex-col gap-4">
            <p className="text-[14px] text-[var(--shapeiro-ink-muted)]">
              {fillTemplate(info.needsNewPassword ? copy.newText : copy.knownText, { email: info.email })}
            </p>
            <Input type="password" label={info.needsNewPassword ? copy.newPassword : copy.currentPassword}
              value={password} onChange={(event) => setPassword(event.target.value)}
              autoComplete={info.needsNewPassword ? 'new-password' : 'current-password'} minLength={8} maxLength={128} required autoFocus />
            <Button type="submit" variant="primary" loading={busy}>{copy.submit}</Button>
          </form>
        )}
      </InnerCard>
    </main>
  );
}
