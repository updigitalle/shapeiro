'use client';

import { useCallback, useState, type FormEvent } from 'react';
import { MODULE_CATALOG, WHATSAPP_MODULE, type AcademyDetail, type InviteLink, type ModuleKey, type PlatformPlan } from '@shapeiro/contracts';
import { Button, CardHeading, ConfirmDialog, Input, StatTile, SurfaceCard } from '@shapeiro/ui';
import { ptBR } from '../../i18n';
import { platformApi } from '../../lib/api-platform';
import { fillTemplate } from '../../lib/i18n-format';
import { InviteLinkCard } from '../admin/invite-link-card';
import { ContractFields, ContractSummary } from './contract-fields';
import { changesOf, contractOf, readContract, type ContractErrors } from './contract-terms';
import { InvoiceStatus } from './invoice-status';
import { LimitActions } from './limit-actions';
import { ModulePicker } from './module-picker';
import { ago, dayOf, ErrorNote, messageOf, PageSkeleton, PlatformPage, SituationPill, usePlatformData } from './platform-parts';

const copy = ptBR.platform;
const t = copy.detail;
const nameOf = (key: ModuleKey) => MODULE_CATALOG.find((m) => m.key === key)?.name ?? key;

export function AcademyDetailView({ id }: { id: string }) {
  const loader = useCallback(() => platformApi.detail(id), [id]);
  const { data, setData, error, reload } = usePlatformData(loader);
  const { data: plans } = usePlatformData(platformApi.plans);
  const [link, setLink] = useState<InviteLink | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const academy = data?.academy;
  const over = academy?.memberLimit && academy.activeMembers > academy.memberLimit && academy.situation !== 'BLOCKED'
    ? { active: academy.activeMembers, limit: academy.memberLimit } : null;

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
          {over && (
            <SurfaceCard className="flex flex-col gap-3" data-testid="over-limit">
              <CardHeading title={copy.limit.title} />
              <p className="text-[14px] text-[var(--shapeiro-ink-soft)]">{fillTemplate(copy.limit.text, over)}</p>
              <LimitActions academy={academy.name} members={over} contact={academy.owner} planHref="#contrato" onBlock={() => setConfirming(true)} />
            </SurfaceCard>
          )}
          <section className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
            <StatTile tint="dark" art="dumbbell" label={t.activeMembers} value={data.usage.activeMembers} hint={academy.memberLimit ? fillTemplate(t.activeMembersLimit, { limit: academy.memberLimit }) : fillTemplate(t.activeMembersHint, { total: data.usage.members })} />
            <StatTile art="stopwatch" label={t.checkIns} value={data.usage.checkIns30d} />
            <StatTile art="rings" label={t.app} value={data.usage.appMembers} />
            <StatTile art="kettlebell" label={t.staff} value={data.usage.staff} hint={fillTemplate(t.lastAccess, { date: ago(academy.lastAccessAt) })} />
          </section>

          <div className="grid items-start gap-4 lg:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-4">
              <SurfaceCard id="contrato" className="scroll-mt-32 lg:scroll-mt-6">
                {plans ? <PlanForm key={JSON.stringify([academy.name, contractOf(academy), academy.trialUntil, academy.contract])} data={data} plans={plans} onSaved={setData} /> : <PageSkeleton />}
              </SurfaceCard>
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
                        {h.detail && <span className="block first-letter:uppercase text-[13px] text-[var(--shapeiro-ink-muted)]">{h.detail}</span>}</span>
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

function PlanForm({ data: { academy }, plans, onSaved }: SectionProps & { plans: PlatformPlan[] }) {
  const [initial] = useState(() => contractOf(academy));
  const [contract, setContract] = useState(initial);
  const [name, setName] = useState(academy.name);
  const [errors, setErrors] = useState<ContractErrors>({});
  const [confirming, setConfirming] = useState(false);
  const { busy, error, save } = useSave(onSaved);
  const touched = JSON.stringify(contract) !== JSON.stringify(initial);

  function send() {
    setConfirming(false);
    const changes = touched ? changesOf(readContract(initial, plans).input, readContract(contract, plans).input) : {};
    void save(() => platformApi.update(academy.id, { name, ...changes }));
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const found = touched ? readContract(contract, plans).errors : {};
    setErrors(found);
    if (Object.keys(found).length) return;
    if (initial.whatsapp && !contract.whatsapp) setConfirming(true);
    else send();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" data-testid="plan-form">
      <CardHeading title={t.planTitle} hint={academy.plan ? t.planHint : t.noPlanHint} />
      <Input label={copy.form.name} name="name" required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      <ContractFields form={contract} onChange={(change) => setContract((c) => ({ ...c, ...change }))} errors={errors} plans={plans} academy={academy} />
      <ContractSummary form={contract} plans={plans} academy={academy} />
      {error && <ErrorNote message={error} />}
      <div><Button type="submit" variant="primary" loading={busy} disabled={!touched && name === academy.name} data-testid="save-plan">{copy.form.save}</Button></div>
      <ConfirmDialog open={confirming} tone="danger" title={copy.contract.whatsappOffTitle} description={t.disableText} confirmLabel={copy.form.save}
        onCancel={() => setConfirming(false)} onConfirm={send} />
    </form>
  );
}

function Modules({ data: { academy }, onSaved }: SectionProps) {
  const [current] = useState<ModuleKey[]>(() => academy.modules.filter((k) => k !== WHATSAPP_MODULE));
  const [value, setValue] = useState<ModuleKey[]>(current);
  const [confirming, setConfirming] = useState(false);
  const { busy, error, save } = useSave(onSaved);
  const removed = current.filter((k) => !value.includes(k));
  const changed = removed.length > 0 || value.some((k) => !current.includes(k));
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
