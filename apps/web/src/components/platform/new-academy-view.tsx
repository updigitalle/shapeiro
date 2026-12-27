'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import type { CreatedAcademy, PlatformPlan } from '@shapeiro/contracts';
import { Button, CardHeading, Input, SurfaceCard } from '@shapeiro/ui';
import { ptBR } from '../../i18n';
import { platformApi } from '../../lib/api-platform';
import { fillTemplate } from '../../lib/i18n-format';
import { InviteLinkCard } from '../admin/invite-link-card';
import { ContractFields, ContractSummary } from './contract-fields';
import { newContract, readContract, type ContractErrors, type ContractForm } from './contract-terms';
import { ButtonLink, ErrorNote, messageOf, PageSkeleton, PlatformPage, usePlatformData } from './platform-parts';

const copy = ptBR.platform;
const t = copy.form;
const EMPTY = { name: '', ownerName: '', ownerEmail: '' };
const back = { href: '/plataforma/academias', label: copy.academies };

export function NewAcademyView() {
  const { data: plans, error, reload } = usePlatformData(platformApi.plans);
  const [created, setCreated] = useState<CreatedAcademy | null>(null);

  if (created) {
    return (
      <PlatformPage title={fillTemplate(copy.created.title, { name: created.academy.name })} subtitle={copy.created.text} back={back}>
        <InviteLinkCard name={created.academy.owner?.name ?? ''} invite={created.invite} onClose={() => setCreated(null)} />
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`/plataforma/academias/${created.academy.id}`} testId="open-created">{copy.created.open}</ButtonLink>
          <Button variant="secondary" onClick={() => setCreated(null)}>{copy.created.another}</Button>
        </div>
      </PlatformPage>
    );
  }
  return (
    <PlatformPage title={copy.newAcademy} back={back}>
      {error && <ErrorNote message={error} onRetry={() => void reload()} />}
      {!plans && !error && <PageSkeleton />}
      {plans && <NewAcademyForm plans={plans} onCreated={(academy) => { setCreated(academy); window.scrollTo({ top: 0 }); }} />}
    </PlatformPage>
  );
}

function NewAcademyForm({ plans, onCreated }: { plans: PlatformPlan[]; onCreated: (created: CreatedAcademy) => void }) {
  const [form, setForm] = useState(EMPTY);
  const [contract, setContract] = useState<ContractForm>(() => newContract(plans[0]?.id ?? ''));
  const [errors, setErrors] = useState<ContractErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const field = (key: keyof typeof EMPTY) => ({
    name: key, value: form[key], required: true, onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value })),
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    const { input, errors: found } = readContract(contract, plans);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    setError(null);
    try {
      onCreated(await platformApi.create({ ...form, ...input }));
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]" data-testid="new-academy">
      <SurfaceCard className="flex min-w-0 flex-col gap-7">
        <Group title={t.academy} hint={t.academyHint}><Input label={t.name} autoComplete="off" minLength={2} {...field('name')} /></Group>
        <Group title={t.owner} hint={t.ownerHint}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label={t.ownerName} autoComplete="off" minLength={2} {...field('ownerName')} />
            <Input label={t.ownerEmail} type="email" autoComplete="off" {...field('ownerEmail')} />
          </div>
        </Group>
        <Group title={t.plan} hint={t.planHint}>
          <ContractFields form={contract} onChange={(change) => setContract((c) => ({ ...c, ...change }))} errors={errors} plans={plans} />
        </Group>
      </SurfaceCard>
      <SurfaceCard className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-6">
        <CardHeading title={copy.contract.summary} />
        <ContractSummary form={contract} plans={plans} />
        {error && <ErrorNote message={error} />}
        <div><Button type="submit" variant="primary" loading={busy} data-testid="create-academy">{t.create}</Button></div>
      </SurfaceCard>
    </form>
  );
}

function Group({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return <section className="flex flex-col gap-4"><CardHeading title={title} hint={hint} />{children}</section>;
}
