'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { DEFAULT_OPTIONAL_MODULES, type CreatedAcademy, type ModuleKey } from '@shapeiro/contracts';
import { Button, CardHeading, Input, SurfaceCard } from '@shapeiro/ui';
import { ptBR } from '../../i18n';
import { platformApi } from '../../lib/api-platform';
import { fillTemplate } from '../../lib/i18n-format';
import { InviteLinkCard } from '../admin/invite-link-card';
import { ModulePicker } from './module-picker';
import { ButtonLink, ErrorNote, messageOf, PlatformPage, toCents, usePlatformData } from './platform-parts';

const copy = ptBR.platform;
const t = copy.form;
const EMPTY = { name: '', ownerName: '', ownerEmail: '', price: '', dueDay: '10', graceDays: '7' };
const back = { href: '/plataforma/academias', label: copy.academies };

export function NewAcademyView() {
  // Confere a sessão antes de a pessoa preencher tudo.
  usePlatformData(platformApi.list);
  const [form, setForm] = useState(EMPTY);
  const [modules, setModules] = useState<ModuleKey[]>(DEFAULT_OPTIONAL_MODULES);
  const [priceError, setPriceError] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<CreatedAcademy | null>(null);

  const field = (key: keyof typeof EMPTY) => ({
    name: key, value: form[key], required: true, onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value })),
  });

  async function submit(event: FormEvent) {
    event.preventDefault();
    const priceCents = toCents(form.price);
    setPriceError(priceCents === null ? t.invalidPrice : undefined);
    if (priceCents === null) return;
    setBusy(true);
    setError(null);
    try {
      setCreated(await platformApi.create({ name: form.name, ownerName: form.ownerName, ownerEmail: form.ownerEmail,
        priceCents, dueDay: Number(form.dueDay), graceDays: Number(form.graceDays), modules }));
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    const again = () => { setCreated(null); setForm(EMPTY); setModules(DEFAULT_OPTIONAL_MODULES); };
    return (
      <PlatformPage title={fillTemplate(copy.created.title, { name: created.academy.name })} subtitle={copy.created.text} back={back}>
        <InviteLinkCard name={created.academy.owner?.name ?? ''} invite={created.invite} onClose={again} />
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`/plataforma/academias/${created.academy.id}`} testId="open-created">{copy.created.open}</ButtonLink>
          <Button variant="secondary" onClick={again}>{copy.created.another}</Button>
        </div>
      </PlatformPage>
    );
  }

  return (
    <PlatformPage title={copy.newAcademy} back={back}>
      <form onSubmit={submit} className="grid items-start gap-4 lg:grid-cols-2" data-testid="new-academy">
        <SurfaceCard className="flex flex-col gap-7">
          <Group title={t.academy} hint={t.academyHint}><Input label={t.name} autoComplete="off" minLength={2} {...field('name')} /></Group>
          <Group title={t.owner} hint={t.ownerHint}>
            <Input label={t.ownerName} autoComplete="off" minLength={2} {...field('ownerName')} />
            <Input label={t.ownerEmail} type="email" autoComplete="off" {...field('ownerEmail')} />
          </Group>
          <Group title={t.plan} hint={t.planHint}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label={t.price} inputMode="decimal" placeholder="199,00" {...field('price')} error={priceError} />
              <Input label={t.dueDay} type="number" min={1} max={28} hint={t.dueDayHint} {...field('dueDay')} />
            </div>
            <Input label={t.graceDays} type="number" min={0} max={60} {...field('graceDays')} />
          </Group>
        </SurfaceCard>
        <SurfaceCard className="flex flex-col gap-5">
          <Group title={t.modules} hint={t.modulesHint}><ModulePicker value={modules} onChange={setModules} disabled={busy} /></Group>
          {error && <ErrorNote message={error} />}
          <div><Button type="submit" variant="primary" loading={busy} data-testid="create-academy">{t.create}</Button></div>
        </SurfaceCard>
      </form>
    </PlatformPage>
  );
}

function Group({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return <section className="flex flex-col gap-4"><CardHeading title={title} hint={hint} />{children}</section>;
}
