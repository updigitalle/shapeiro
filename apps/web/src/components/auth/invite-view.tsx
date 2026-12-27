'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { InviteInfo } from '@shapeiro/contracts';
import { Button, InnerCard, Input } from '@shapeiro/ui';
import { ptBR } from '../../i18n';
import { invitesApi } from '../../lib/api';
import { fillTemplate } from '../../lib/i18n-format';
import { formatPhone } from '../../lib/ops-format';

/** Dado do cadastro: aparece acinzentado e não se mexe. */
const LOCKED = 'cursor-not-allowed text-[var(--shapeiro-ink-muted)] opacity-60 hover:border-[var(--shapeiro-border)] focus:border-[var(--shapeiro-border)] focus:bg-[var(--shapeiro-field)]';

export function InviteView({ token }: { token: string }) {
  const copy = ptBR.invite;
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [mismatch, setMismatch] = useState(false);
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
    if (info?.needsNewPassword && password !== confirm) { setMismatch(true); return; }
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
              {info.needsNewPassword ? copy.newText : copy.knownText}
            </p>
            <Input label={copy.fullName} value={info.fullName} readOnly tabIndex={-1} className={LOCKED} />
            <Input type="email" label={copy.email} value={info.email} readOnly tabIndex={-1} className={LOCKED} autoComplete="username" />
            <Input type="tel" label={copy.phone} value={formatPhone(info.phone) || copy.noPhone} readOnly tabIndex={-1} className={LOCKED} hint={copy.wrongData} />
            <Input type="password" label={info.needsNewPassword ? copy.newPassword : copy.currentPassword}
              value={password} onChange={(event) => { setPassword(event.target.value); setMismatch(false); }}
              autoComplete={info.needsNewPassword ? 'new-password' : 'current-password'} minLength={8} maxLength={128} required autoFocus />
            {info.needsNewPassword && (
              <Input type="password" label={copy.confirmPassword} value={confirm} autoComplete="new-password" minLength={8} maxLength={128} required
                onChange={(event) => { setConfirm(event.target.value); setMismatch(false); }} error={mismatch ? copy.mismatch : undefined} />
            )}
            <Button type="submit" variant="primary" loading={busy}>{copy.submit}</Button>
          </form>
        )}
      </InnerCard>
    </main>
  );
}
