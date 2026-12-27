'use client';

import Link from 'next/link';
import type { PlatformOverview } from '@shapeiro/contracts';
import { ptBR } from '../../i18n';
import { fillTemplate } from '../../lib/i18n-format';

const copy = ptBR.platform.limit;
type Item = PlatformOverview['attention'][number];

/** WhatsApp quando há telefone; senão, e-mail. A mensagem já vai escrita, para revisar antes de enviar. */
function contactHref(contact: NonNullable<Item['contact']>, academy: string, members: NonNullable<Item['members']>): string {
  const text = fillTemplate(copy.message, { name: contact.name.split(/\s+/)[0]!, academy, active: members.active, limit: members.limit });
  const digits = contact.phone?.replace(/\D/g, '') ?? '';
  if (digits.length >= 10) return `https://wa.me/${digits.length <= 11 ? `55${digits}` : digits}?text=${encodeURIComponent(text)}`;
  return `mailto:${contact.email}?subject=${encodeURIComponent(fillTemplate(copy.subject, { academy }))}&body=${encodeURIComponent(text)}`;
}

/** O que fazer quando a academia passa do limite de alunos: conversar, mudar o plano ou bloquear. */
export function LimitActions({ academy, members, contact, planHref, onBlock }: {
  academy: string; members: NonNullable<Item['members']>; contact: Item['contact']; planHref: string; onBlock: () => void;
}) {
  const link = 'inline-flex h-9 items-center rounded-full border border-[var(--shapeiro-border)] bg-[var(--shapeiro-card)] px-3.5 text-[13px] font-medium hover:bg-[var(--shapeiro-hover)]';
  return (
    <div className="flex flex-wrap gap-2" data-testid="limit-actions">
      {contact && <a href={contactHref(contact, academy, members)} target="_blank" rel="noreferrer" className={link}>{copy.contact}</a>}
      <Link href={planHref} className={link}>{copy.changePlan}</Link>
      <button type="button" onClick={onBlock} className={`${link} text-[var(--shapeiro-accent)]`}>{copy.block}</button>
    </div>
  );
}
