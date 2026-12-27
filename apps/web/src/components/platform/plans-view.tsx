'use client';

import { useState, type FormEvent } from 'react';
import type { PlatformPlan } from '@shapeiro/contracts';
import { Button, Input, SurfaceCard } from '@shapeiro/ui';
import { ptBR } from '../../i18n';
import { platformApi } from '../../lib/api-platform';
import { fillTemplate } from '../../lib/i18n-format';
import { planRange } from './contract-terms';
import { ErrorNote, messageOf, PageSkeleton, PlatformPage, toCents, usePlatformData } from './platform-parts';

const copy = ptBR.platform;
const t = copy.plans;

export function PlansView() {
  const { data, setData, error, reload } = usePlatformData(platformApi.plans);
  return (
    <PlatformPage title={t.title} subtitle={t.subtitle}>
      {error && <ErrorNote message={error} onRetry={() => void reload()} />}
      {!data && !error && <PageSkeleton />}
      {data && (
        <div className="grid items-stretch gap-4 md:grid-cols-2" data-testid="plan-list">
          {data.map((plan) => <PlanCard key={`${plan.id}|${plan.name}|${plan.priceCents}`} plan={plan} range={planRange(data, plan)} onSaved={setData} />)}
        </div>
      )}
    </PlatformPage>
  );
}

function PlanCard({ plan, range, onSaved }: { plan: PlatformPlan; range: string; onSaved: (plans: PlatformPlan[]) => void }) {
  const initial = { name: plan.name, price: plan.priceCents === null ? '' : (plan.priceCents / 100).toFixed(2).replace('.', ',') };
  const [form, setForm] = useState(initial);
  const [priceError, setPriceError] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const changed = form.name.trim() !== initial.name || form.price !== initial.price;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const priceCents = plan.priceCents === null ? undefined : toCents(form.price);
    setPriceError(priceCents === null || (priceCents !== undefined && priceCents < 100) ? copy.contract.invalidPrice : undefined);
    if (priceCents === null || (priceCents !== undefined && priceCents < 100)) return;
    setBusy(true);
    setError(null);
    try {
      onSaved(await platformApi.updatePlan(plan.id, { name: form.name, priceCents }));
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  }

  return (
    <SurfaceCard>
      <form onSubmit={submit} className="flex h-full flex-col gap-4" data-testid={`plan-card-${plan.id}`}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="font-display text-[20px] font-semibold tracking-[-0.01em]">{range.charAt(0).toUpperCase() + range.slice(1)}</h2>
          <p className="text-[13px] text-[var(--shapeiro-ink-muted)]">{plan.academies ? fillTemplate(t.academies, { count: plan.academies }) : t.noAcademies}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label={t.name} name="name" required minLength={2} maxLength={40} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          {plan.priceCents === null
            ? <p className="self-end pb-2.5 text-[14px] text-[var(--shapeiro-ink-muted)]">{t.customPrice}</p>
            : <Input label={t.price} name="price" inputMode="decimal" value={form.price} error={priceError} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} />}
        </div>
        {error && <ErrorNote message={error} />}
        <div className="mt-auto"><Button type="submit" variant="primary" loading={busy} disabled={!changed}>{copy.form.save}</Button></div>
      </form>
    </SurfaceCard>
  );
}
