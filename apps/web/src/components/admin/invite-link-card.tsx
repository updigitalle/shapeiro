'use client';

import { useState } from 'react';
import type { InviteLink } from '@shapeiro/contracts';
import { Button, InnerCard } from '@shapeiro/ui';
import { ptBR } from '../../i18n';
import { fillTemplate } from '../../lib/i18n-format';

/** Link de convite, para quem convidou copiar e enviar. */
export function InviteLinkCard({ name, invite, onClose }: { name: string; invite: InviteLink; onClose: () => void }) {
  const copy = ptBR.admin.users;
  const [copied, setCopied] = useState(false);
  const url = `${window.location.origin}${invite.path}`;

  return (
    <InnerCard className="flex flex-col gap-3" data-testid="invite-link">
      <h2 className="font-display text-[17px] font-semibold text-[var(--shapeiro-ink)]">{fillTemplate(copy.inviteTitle, { name })}</h2>
      <p className="text-[13px] text-[var(--shapeiro-ink-muted)]">{copy.inviteText}</p>
      <input readOnly value={url} aria-label={copy.copyLink} onFocus={(event) => event.target.select()}
        className="h-10 w-full rounded-[var(--shapeiro-radius-control)] border border-[var(--shapeiro-border)] bg-[var(--shapeiro-field)] px-3 text-[13px] text-[var(--shapeiro-ink)]" />
      <div className="flex gap-2">
        <Button variant="primary" size="sm" onClick={() => { void navigator.clipboard.writeText(url).then(() => setCopied(true)); }}>
          {copied ? copy.copiedLink : copy.copyLink}
        </Button>
        <Button variant="secondary" size="sm" onClick={onClose}>{ptBR.common.close}</Button>
      </div>
    </InnerCard>
  );
}
