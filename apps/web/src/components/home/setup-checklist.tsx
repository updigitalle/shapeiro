'use client';

import Link from 'next/link';
import { ArrowRightIcon, BarbellBar, CardArt, CheckIcon, SlashMark, TINT_SURFACE, type MachineName } from '@shapeiro/ui';
import type { SetupStatus } from '@shapeiro/contracts';
import { ptBR } from '../../i18n';
import { fillTemplate } from '../../lib/i18n-format';
import { Panel, TINT_INK, cardTitle, type Tint } from './home-parts';

const copy = ptBR.platform.setup;
const STEPS: { key: keyof SetupStatus; href: string; art: MachineName }[] = [
  { key: 'academyData', href: '/admin/organizacao', art: 'plate' },
  { key: 'rules', href: '/admin/regras', art: 'stopwatch' },
  { key: 'plans', href: '/admin/planos', art: 'dumbbell' },
  { key: 'team', href: '/admin/usuarios', art: 'rings' },
  { key: 'firstMember', href: '/admin/alunos', art: 'kettlebell' },
];

function StepCard({ step, number, done, next }: { step: (typeof STEPS)[number]; number: number; done: boolean; next: boolean }) {
  const { title, hint } = copy.steps[step.key];
  const tint: Tint = next ? 'brand' : done ? 'plain' : 'sand';
  return (
    <li className={next ? 'order-first col-span-2 lg:order-none' : 'min-w-0'}>
      <Link href={step.href} data-testid={`setup-step-${step.key}`}
        className={`group relative isolate flex h-full min-h-[164px] lg:min-h-[148px] flex-col gap-1 overflow-hidden rounded-[22px] p-4 transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--shapeiro-ink)] motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${TINT_SURFACE[tint]}`}>
        <CardArt name={step.art} width={next ? 168 : 112} lineOpacity={next ? 0.55 : done ? 0.16 : 0.36}
          className={next ? '-bottom-6 -right-4' : `-bottom-6 -right-6 origin-bottom-right scale-[0.82] lg:-bottom-5 lg:scale-100 ${done ? 'opacity-50' : ''}`} />
        <span className="flex min-h-6 items-center justify-between gap-2 pb-2 box-content">
          <span className={`text-[12px] font-semibold ${TINT_INK[tint]}`}>{next ? copy.next : fillTemplate(copy.step, { number })}</span>
          {done
            ? <span aria-hidden className="grid h-6 w-6 place-items-center rounded-full bg-[var(--shapeiro-positive-bg)] text-[var(--shapeiro-positive)]"><CheckIcon size={14} /></span>
            : <SlashMark />}
        </span>
        <span className={`font-display font-semibold leading-tight ${next ? 'text-[24px]' : 'text-[16px]'}`}>{title}</span>
        <span className={`text-[12.5px] leading-snug ${next ? 'max-w-[62%]' : 'max-w-[88%]'} ${TINT_INK[tint]}`}>{hint}</span>
        <span className="sr-only">{done ? copy.done : copy.todo}</span>
        {next && (
          <span aria-hidden className="mt-auto inline-flex items-center gap-1.5 pt-3 text-[13px] font-semibold">
            {copy.start} <ArrowRightIcon size={15} className="transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none" />
          </span>
        )}
      </Link>
    </li>
  );
}

/** Passos do dono para deixar a academia pronta: o próximo em destaque, a barra carrega a cada um; some quando tudo estiver feito. */
export function SetupChecklist({ status }: { status: SetupStatus }) {
  const done = STEPS.filter((s) => status[s.key]).length;
  if (done === STEPS.length) return null;
  const next = STEPS.find((s) => !status[s.key])!.key;
  const left = STEPS.length - done;
  return (
    <Panel testId="setup-checklist">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div>
          <h2 className={cardTitle}>{copy.title}</h2>
          <p className="mt-0.5 text-[12.5px] text-[var(--shapeiro-ink-muted)]">{fillTemplate(copy.left, { count: left })}</p>
        </div>
        <div className="flex w-full items-center gap-3 sm:w-[260px]">
          <BarbellBar percent={(done / STEPS.length) * 100} />
          <span className="text-[20px] font-bold leading-none tabular-nums text-[var(--shapeiro-ink)] [font-family:var(--shapeiro-font-numeric)]">{done}/{STEPS.length}</span>
        </div>
      </div>
      <ol className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        {STEPS.map((step, i) => <StepCard key={step.key} step={step} number={i + 1} done={status[step.key]} next={step.key === next} />)}
      </ol>
    </Panel>
  );
}
