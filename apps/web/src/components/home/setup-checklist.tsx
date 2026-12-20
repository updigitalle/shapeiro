'use client';

import Link from 'next/link';
import type { SetupStatus } from '@shapeiro/contracts';
import { ptBR } from '../../i18n';

const copy = ptBR.platform.setup;
const STEPS: { key: keyof SetupStatus; href: string }[] = [
  { key: 'academyData', href: '/admin/organizacao' },
  { key: 'rules', href: '/admin/regras' },
  { key: 'plans', href: '/admin/planos' },
  { key: 'team', href: '/admin/usuarios' },
  { key: 'firstMember', href: '/admin/alunos' },
];

/** Lista do dono para deixar a academia pronta; some quando tudo estiver feito. */
export function SetupChecklist({ status }: { status: SetupStatus }) {
  const done = STEPS.filter((s) => status[s.key]).length;
  if (done === STEPS.length) return null;
  return (
    <section data-testid="setup-checklist" className="flex flex-col gap-3 rounded-[22px] border border-[var(--shapeiro-border)] bg-[var(--shapeiro-card)] px-5 py-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-[18px] font-semibold text-[var(--shapeiro-ink)]">{copy.title}</h2>
        <span className="text-[13px] text-[var(--shapeiro-ink-muted)]">{done}/{STEPS.length}</span>
      </div>
      <ol className="flex flex-col gap-2">
        {STEPS.map(({ key, href }) => (
          <li key={key} className="flex items-center gap-3 text-[14px]">
            <span aria-hidden className={`grid h-5 w-5 place-items-center rounded-full border text-[11px] ${status[key]
              ? 'border-transparent bg-[var(--shapeiro-positive-bg)] text-[var(--shapeiro-positive)]'
              : 'border-[var(--shapeiro-border-strong)]'}`}>{status[key] ? '✓' : ''}</span>
            {status[key]
              ? <span className="text-[var(--shapeiro-ink-muted)] line-through">{copy[key]}</span>
              : <Link href={href} className="text-[var(--shapeiro-ink)] underline underline-offset-2">{copy[key]}</Link>}
            <span className="sr-only">{status[key] ? copy.done : copy.todo}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
