'use client';

import { useCallback, useState, type FormEvent } from 'react';
import { MODULE_CATALOG, type AcademyDetail, type InviteLink, type ModuleKey } from '@shapeiro/contracts';
import { Button, CardHeading, ConfirmDialog, Input, StatTile, SurfaceCard } from '@shapeiro/ui';
import { ptBR } from '../../i18n';
import { platformApi } from '../../lib/api-platform';
import { fillTemplate } from '../../lib/i18n-format';
import { InviteLinkCard } from '../admin/invite-link-card';
import { InvoiceStatus } from './invoice-status';
import { ModulePicker } from './module-picker';
import { ago, dayOf, ErrorNote, messageOf, PageSkeleton, PlatformPage, SituationPill, toCents, usePlatformData } from './platform-parts';

const copy = ptBR.platform;
const t = copy.detail;
const nameOf = (key: ModuleKey) => MODULE_CATALOG.find((m) => m.key === key)?.name ?? key;

export function AcademyDetailView({ id }: { id: string }) {
  const loader = useCallback(() => platformApi.detail(id), [id]);
  const { data, setData, error, reload } = usePlatformData(loader);
  const [link, setLink] = useState<InviteLink | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const academy = data?.academy;

  async function run(action: () => Promise<unknown>) {
    setNotice(null);
    try {
      await action();
      await reload();
    } catch (e) {
      setNotice(messageOf(e));
    }
  }
  const unblock = () => run(async () => {
    await platformApi.setBlocked(id, false);
    if ((await platformApi.detail(id)).academy.situation === 'BLOCKED') setNotice(t.stillBlocked);
  });
  const newLink = () => run(async () => setLink(academy!.owner!.status === 'INVITED' ? await platformApi.invite(id) : await platformApi.resetLink(academy!.owner!.email)));

  return (
    <PlatformPage title={academy?.name ?? copy.academies} back={{ href: '/plataforma/academias', label: t.back }}
      subtitle={academy && (
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <SituationPill academy={academy} />
          {academy.owner && <span className="break-all">{academy.owner.name}, {academy.owner.email}</span>}
          <span>{fillTemplate(t.since, { date: dayOf(academy.createdAt) })}</span>
        </span>
      )}
      actions={academy && <>
        {academy.owner && <Button variant="secondary" onClick={() => void newLink()}>{academy.owner.status === 'INVITED' ? t.newLink : t.ownerReset}</Button>}
        {academy.situation === 'BLOCKED'
          ? <Button variant="primary" onClick={() => void unblock()} data-testid="unblock">{t.unblock}</Button>
          : <Button variant="secondary" onClick={() => setConfirming(true)} data-testid="block">{t.block}</Button>}
      </>}>
      {error && <ErrorNote message={error} onRetry={() => void reload()} />}
      {notice && <ErrorNote message={notice} />}
      {link && <InviteLinkCard name={academy?.owner?.name ?? ''} invite={link} onClose={() => setLink(null)} />}
      {!data && !error && <PageSkeleton />}

      {data && academy && (
        <>
          <section className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
            <StatTile tint="dark" art="dumbbell" label={t.activeMembers} value={data.usage.activeMembers} hint={fillTemplate(t.activeMembersHint, { total: data.usage.members })} />
            <StatTile art="stopwatch" label={t.checkIns} value={data.usage.checkIns30d} />
            <StatTile art="rings" label={t.app} value={data.usage.appMembers} />
            <StatTile art="kettlebell" label={t.staff} value={data.usage.staff} hint={fillTemplate(t.lastAccess, { date: ago(academy.lastAccessAt) })} />
          </section>

          <div className="grid items-start gap-4 lg:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-4">
              <SurfaceCard><PlanForm key={`${academy.name}|${academy.priceCents}|${academy.dueDay}|${academy.graceDays}`} data={data} onSaved={setData} /></SurfaceCard>
              <SurfaceCard>
                <CardHeading title={t.invoices} />
                {data.invoices.length === 0 && <p className="mt-3 text-[14px] text-[var(--shapeiro-ink-muted)]">{t.noInvoices}</p>}
                <ul className="mt-1 flex flex-col divide-y divide-[var(--shapeiro-border)]" data-testid="invoice-list">
                  {data.invoices.map((i) => <li key={i.id} className="flex py-3"><InvoiceStatus invoice={i} onChange={(invoiceId, paid) => run(() => platformApi.setPaid(invoiceId, paid))} /></li>)}
                </ul>
              </SurfaceCard>
              <SurfaceCard><Notes data={data} onSaved={setData} /></SurfaceCard>
            </div>
            <div className="flex min-w-0 flex-col gap-4">
              <SurfaceCard><Modules key={academy.modules.join()} data={data} onSaved={setData} /></SurfaceCard>
              <SurfaceCard>
                <CardHeading title={t.history} />
                {data.history.length === 0 && <p className="mt-3 text-[14px] text-[var(--shapeiro-ink-muted)]">{t.noHistory}</p>}
                <ul className="shapeiro-scroll mt-2 flex max-h-[360px] flex-col divide-y divide-[var(--shapeiro-border)] overflow-y-auto" data-testid="history">
                  {data.history.map((h) => (
                    <li key={h.id} className="flex items-start justify-between gap-4 py-2.5 text-[14px]">
                      <span className="min-w-0"><span className="block font-medium">{t.actions[h.action] ?? h.action}</span>
                        {h.detail && <span className="block text-[13px] text-[var(--shapeiro-ink-muted)]">{h.detail}</span>}</span>
                      <time dateTime={h.createdAt} className="shrink-0 text-[13px] tabular-nums text-[var(--shapeiro-ink-muted)]">{dayOf(h.createdAt)}</time>
                    </li>
                  ))}
                </ul>
              </SurfaceCard>
            </div>
          </div>
        </>
      )}

      <ConfirmDialog open={confirming} title={t.block} tone="danger" description={t.blockWarning} confirmLabel={t.block}
        onCancel={() => setConfirming(false)} onConfirm={() => { setConfirming(false); void run(() => platformApi.setBlocked(id, true)); }} />
    </PlatformPage>
  );
}

interface SectionProps { data: AcademyDetail; onSaved: (data: AcademyDetail) => void }

/** Salva uma parte da ficha e mostra o resultado ao lado do botão. */
function useSave(onSaved: SectionProps['onSaved']) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function save(action: () => Promise<AcademyDetail>) {
    setBusy(true);
    setError(null);
    try {
      onSaved(await action());
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, save };
}

function PlanForm({ data: { academy }, onSaved }: SectionProps) {
  const f = copy.form;
  const initial = { name: academy.name, price: academy.priceCents === null ? '' : (academy.priceCents / 100).toFixed(2).replace('.', ','),
    dueDay: String(academy.dueDay ?? 10), graceDays: String(academy.graceDays ?? 7) };
  const [form, setForm] = useState(initial);
  const [priceError, setPriceError] = useState<string>();
  const { busy, error, save } = useSave(onSaved);
  const field = (key: keyof typeof initial) => ({
    name: key, value: form[key], onChange: (e: { target: { value: string } }) => setForm((v) => ({ ...v, [key]: e.target.value })) });
  const planChanged = form.price !== initial.price || form.dueDay !== initial.dueDay || form.graceDays !== initial.graceDays;
  const changed = planChanged || form.name !== initial.name;

  function submit(event: FormEvent) {
    event.preventDefault();
    const priceCents = toCents(form.price);
    setPriceError(planChanged && priceCents === null ? f.invalidPrice : undefined);
    if (planChanged && priceCents === null) return;
    void save(() => platformApi.update(academy.id, { name: form.name,
      ...(planChanged ? { priceCents: priceCents!, dueDay: Number(form.dueDay), graceDays: Number(form.graceDays) } : {}) }));
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" data-testid="plan-form">
      <CardHeading title={t.planTitle} hint={academy.priceCents === null ? t.noPlanHint : t.planHint} />
      <Input label={f.name} required minLength={2} maxLength={120} {...field('name')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label={f.price} inputMode="decimal" {...field('price')} error={priceError} />
        <Input label={f.dueDay} type="number" min={1} max={28} required hint={f.dueDayHint} {...field('dueDay')} />
      </div>
      <Input label={f.graceDays} type="number" min={0} max={60} required {...field('graceDays')} />
      {error && <ErrorNote message={error} />}
      <div><Button type="submit" variant="primary" loading={busy} disabled={!changed} data-testid="save-plan">{f.save}</Button></div>
    </form>
  );
}

function Modules({ data: { academy }, onSaved }: SectionProps) {
  const [value, setValue] = useState<ModuleKey[]>(academy.modules);
  const [confirming, setConfirming] = useState(false);
  const { busy, error, save } = useSave(onSaved);
  const removed = academy.modules.filter((k) => !value.includes(k));
  const changed = removed.length > 0 || value.some((k) => !academy.modules.includes(k));
  const send = () => { setConfirming(false); void save(() => platformApi.setModules(academy.id, value)); };
  return (
    <div className="flex flex-col gap-4">
      <CardHeading title={copy.form.modules} hint={copy.form.modulesHint} />
      <ModulePicker value={value} onChange={setValue} disabled={busy} />
      {error && <ErrorNote message={error} />}
      <div><Button variant="primary" loading={busy} disabled={!changed} onClick={() => (removed.length ? setConfirming(true) : send())} data-testid="save-modules">{copy.form.save}</Button></div>
      <ConfirmDialog open={confirming} tone="danger" title={fillTemplate(t.disableTitle, { names: removed.map(nameOf).join(', ') })}
        description={t.disableText} confirmLabel={t.disableConfirm} onCancel={() => setConfirming(false)} onConfirm={send} />
    </div>
  );
}

function Notes({ data, onSaved }: SectionProps) {
  const [value, setValue] = useState(data.notes ?? '');
  const { busy, error, save } = useSave(onSaved);
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void save(() => platformApi.update(data.academy.id, { notes: value })); }}>
      <CardHeading title={t.notes} hint={t.notesHint} />
      <textarea aria-label={t.notesLabel} rows={4} maxLength={2000} value={value} onChange={(e) => setValue(e.target.value)} data-testid="notes"
        className="w-full resize-y rounded-[var(--shapeiro-radius-control)] border border-[var(--shapeiro-border)] bg-[var(--shapeiro-field)] px-3.5 py-2.5 text-[14px] leading-relaxed text-[var(--shapeiro-ink)] hover:border-[var(--shapeiro-border-strong)]" />
      {error && <ErrorNote message={error} />}
      <div><Button type="submit" variant="secondary" loading={busy} disabled={value.trim() === (data.notes ?? '')} data-testid="save-notes">{copy.form.save}</Button></div>
    </form>
  );
}
