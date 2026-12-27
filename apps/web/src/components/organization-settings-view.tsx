'use client';

import { useCallback, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { PERMISSIONS, UpdateOrganizationSchema } from '@shapeiro/contracts';
import type { Organization, Unit, UpdateOrganizationInput } from '@shapeiro/contracts';
import {
  BandCard,
  BuildingIcon,
  Button,
  Drawer,
  FocusCard,
  InnerCard,
  Input,
  PencilIcon,
  Select,
} from '@shapeiro/ui';
import { ptBR } from '../i18n';
import { organizationApi, unitsApi } from '../lib/api';
import { apiErrorFeedback, zodFieldErrors } from '../lib/form-errors';
import type { FieldErrors } from '../lib/form-errors';
import { fillTemplate } from '../lib/i18n-format';
import { hasPermission } from '../lib/permissions';
import { formatPhone } from '../lib/ops-format';
import { useApiResource } from '../lib/use-api-resource';
import { AdminNoticeCard, useAdminShell } from './admin-shell';
import { FormAlert } from './admin/form-alert';
import { AdminPageHeader } from './admin/page-header';
import { AdminAccessDenied, AdminErrorState, AdminLoadingState } from './admin/page-states';
import { useSession } from './session-provider';
import { AcademyTabs } from './admin/section-tabs';
import { AcademyContactDrawer } from './admin/academy-contact-drawer';

const TIMEZONES = [
  'America/Sao_Paulo',
  'America/Manaus',
  'America/Fortaleza',
  'America/Recife',
  'America/Cuiaba',
  'America/Rio_Branco',
];

type DrawerKind = 'profile' | 'contact' | null;

export function OrganizationSettingsView() {
  const { user, activeUnitId, refreshSession } = useSession();
  const { refreshTick } = useAdminShell();
  const copy = ptBR.admin.organization;
  const canRead = hasPermission(user, PERMISSIONS.ORGANIZATION_READ);
  const canUpdate = hasPermission(user, PERMISSIONS.ORGANIZATION_UPDATE);

  const loader = useCallback((signal?: AbortSignal) => organizationApi.get(signal), []);
  const org = useApiResource(loader, [refreshTick], canRead);
  // Endereço e contato ficam na unidade da academia (ADR-007) e aparecem no app do aluno (ADR-025).
  const canEditContact = hasPermission(user, PERMISSIONS.UNITS_UPDATE);
  const unitsLoader = useCallback((signal?: AbortSignal) => unitsApi.list(signal), []);
  const units = useApiResource(unitsLoader, [refreshTick], hasPermission(user, PERMISSIONS.UNITS_READ));
  const unit: Unit | undefined = units.data?.find((u) => u.id === activeUnitId) ?? units.data?.find((u) => u.isDefault) ?? units.data?.[0];
  const [drawer, setDrawer] = useState<DrawerKind>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!canRead) return <AdminAccessDenied permission={PERMISSIONS.ORGANIZATION_READ} />;

  const handleSaved = async (updated: Organization) => {
    org.setData(updated);
    setDrawer(null);
    setNotice(copy.savedNotice);
    await refreshSession({ silent: true });
  };

  const openDrawer = (kind: DrawerKind) => { setNotice(null); setDrawer(kind); };
  const data = org.data;

  return (
    <>
      <AdminPageHeader
        title={ptBR.admin.nav.organization}
      />
      <AcademyTabs />

      {notice && <AdminNoticeCard message={notice} onDismiss={() => setNotice(null)} />}

      {org.loading && !data ? (
        <AdminLoadingState />
      ) : org.error || !data ? (
        org.error && <AdminErrorState error={org.error} onRetry={() => void org.reload()} />
      ) : (
        <BandCard>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1.35fr]">
            <AcademySummary organization={data} unit={unit}
              onEditProfile={canUpdate ? () => openDrawer('profile') : undefined}
              onEditContact={canEditContact ? () => openDrawer('contact') : undefined} />

            <InnerCard className="flex flex-col gap-4">
              <SectionHeader
                title={copy.profileTitle}
                action={
                  canUpdate ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<PencilIcon size={14} />}
                      onClick={() => openDrawer('profile')}
                      data-testid="edit-organization-profile"
                    >
                      {copy.editProfile}
                    </Button>
                  ) : undefined
                }
              />
              <dl className="grid grid-cols-1 gap-x-4 gap-y-3 border-t border-[var(--shapeiro-border)] pt-4 text-[13px] sm:grid-cols-2">
                <Field label={copy.fields.name} value={data.name} hint={copy.nameHint} wide />
                <Field label={copy.fields.legalName} value={data.legalName} />
                <Field label={copy.fields.document} value={data.document} numeric />
                <Field label={copy.fields.supportPhone} value={data.supportPhone && formatPhone(data.supportPhone)} numeric />
                <Field label={copy.fields.supportEmail} value={data.supportEmail} />
              </dl>
            </InnerCard>
          </div>

          {unit && <ContactCard unit={unit} onEdit={canEditContact ? () => openDrawer('contact') : undefined} />}
        </BandCard>
      )}

      {data && canUpdate && (
        <ProfileDrawer
          key={`profile-${data.updatedAt}`}
          open={drawer === 'profile'}
          organization={data}
          onClose={() => setDrawer(null)}
          onSaved={(updated) => void handleSaved(updated)}
        />
      )}
      {unit && canEditContact && (
        <AcademyContactDrawer
          open={drawer === 'contact'}
          unit={unit}
          onClose={() => setDrawer(null)}
          onSaved={() => { setDrawer(null); setNotice(ptBR.ops.academy.saved); void units.reload(); }}
        />
      )}
    </>
  );
}

function ContactCard({ unit, onEdit }: { unit: Unit; onEdit?: () => void }) {
  const a = ptBR.ops.academy;
  const street = [unit.address.addressLine1, unit.address.neighborhood].filter(Boolean).join(' · ');
  const cityLine = [[unit.address.city, unit.address.state].filter(Boolean).join('/'), unit.address.postalCode].filter(Boolean).join(' · ');
  return (
    <InnerCard className="flex flex-col gap-4" data-testid="academy-contact-card">
      <SectionHeader title={a.contactTitle} action={onEdit ? (
        <Button variant="secondary" size="sm" leftIcon={<PencilIcon size={14} />} onClick={onEdit} data-testid="edit-academy-contact-settings">
          {a.editContact}
        </Button>
      ) : undefined} />
      <dl className="grid grid-cols-1 gap-x-4 gap-y-3 border-t border-[var(--shapeiro-border)] pt-4 text-[13px] sm:grid-cols-2 lg:grid-cols-3">
        <Field label={a.address} value={[street, cityLine].filter(Boolean).join(', ') || null} />
        <Field label={a.phone} value={unit.phone && formatPhone(unit.phone)} numeric />
        <Field label={a.email} value={unit.email} />
        <Field label={a.instagram} value={unit.instagram ? `@${unit.instagram}` : null} />
        <Field label={a.openingHours} value={unit.openingHours} />
      </dl>
      <p className="text-[12px] text-[var(--shapeiro-ink-muted)]">{a.appHint}</p>
    </InnerCard>
  );
}

function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="font-display text-[17px] font-semibold tracking-[-0.01em] text-[var(--shapeiro-ink)]">{title}</h2>
      </div>
      {action}
    </div>
  );
}

function Field({ label, value, numeric, hint, wide }: {
  label: string;
  value: string | null | undefined;
  numeric?: boolean;
  hint?: string;
  wide?: boolean;
}) {
  return (
    <div className={`min-w-0 ${wide ? 'sm:col-span-2' : ''}`}>
      <dt className="text-[12px] text-[var(--shapeiro-ink-muted)]">{label}</dt>
      <dd className={`mt-0.5 whitespace-pre-line font-medium text-[var(--shapeiro-ink)] [overflow-wrap:anywhere] ${numeric ? 'tabular-nums' : ''}`}>
        {value || <span className="font-normal text-[var(--shapeiro-ink-muted)]">{ptBR.common.notProvided}</span>}
      </dd>
      {hint && <dd className="mt-0.5 text-[12px] text-[var(--shapeiro-ink-muted)]">{hint}</dd>}
    </div>
  );
}

/** Resumo para o dono: o que o aluno vê no app e o que ainda falta preencher (tocar abre o formulário certo). */
function AcademySummary({ organization, unit, onEditProfile, onEditContact }: {
  organization: Organization;
  unit: Unit | undefined;
  onEditProfile?: () => void;
  onEditContact?: () => void;
}) {
  const copy = ptBR.admin.organization;
  const a = ptBR.ops.academy;
  // Mesma montagem de endereço do app do aluno
  const address = unit && [unit.address.addressLine1, unit.address.neighborhood, [unit.address.city, unit.address.state].filter(Boolean).join('/')].filter(Boolean).join(' · ');
  const visible = unit ? [unit.openingHours, address, unit.phone && formatPhone(unit.phone), unit.instagram && `@${unit.instagram}`].filter(Boolean) : [];
  const missing = [
    ...(unit ? [
      { label: a.address, empty: !unit.address.addressLine1, onEdit: onEditContact },
      { label: a.phone, empty: !unit.phone, onEdit: onEditContact },
      { label: a.email, empty: !unit.email, onEdit: onEditContact },
      { label: a.instagram, empty: !unit.instagram, onEdit: onEditContact },
      { label: a.openingHours, empty: !unit.openingHours, onEdit: onEditContact },
    ] : []),
    { label: copy.fields.legalName, empty: !organization.legalName, onEdit: onEditProfile },
    { label: copy.fields.document, empty: !organization.document, onEdit: onEditProfile },
  ].filter((item) => item.empty);
  const chip = 'inline-flex items-center rounded-full bg-[var(--shapeiro-focus-chip)] px-3.5 text-[13px] text-[var(--shapeiro-focus-ink)]';

  return (
    <FocusCard
      eyebrow={copy.summaryEyebrow}
      title={organization.name}
      subtitle={unit && unit.name !== organization.name ? unit.name : undefined}
      icon={<BuildingIcon size={18} />}
      art={false}
      data-testid="academy-summary"
    >
      <div className="flex flex-col gap-4 border-t border-[var(--shapeiro-focus-border)] pt-4">
        {unit && (
          <div className="flex flex-col gap-1.5" data-testid="academy-summary-contact">
            <p className="text-[12px] text-[var(--shapeiro-focus-muted)]">{copy.summaryContact}</p>
            {visible.length > 0
              ? visible.map((line) => <p key={line} className="whitespace-pre-line text-[14px] tabular-nums [overflow-wrap:anywhere]">{line}</p>)
              : <p className="text-[14px]">{copy.summaryNoContact}</p>}
          </div>
        )}
        <div className="flex flex-col gap-2" data-testid="academy-summary-missing">
          <p className="text-[12px] text-[var(--shapeiro-focus-muted)]">{missing.length > 0 ? copy.summaryMissing : copy.summaryComplete}</p>
          {missing.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {missing.map((item) => (
                <li key={item.label}>
                  {item.onEdit ? (
                    <button type="button" onClick={item.onEdit} aria-label={fillTemplate(copy.summaryFill, { field: item.label })}
                      className={`${chip} h-11 transition-opacity duration-150 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--shapeiro-focus-ink)] sm:h-9`}>
                      {item.label}
                    </button>
                  ) : <span className={`${chip} h-9`}>{item.label}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </FocusCard>
  );
}

interface OrgDrawerProps {
  open: boolean;
  organization: Organization;
  onClose: () => void;
  onSaved: (organization: Organization) => void;
}

/** Fluxo comum: valida no cliente com o contrato e envia PATCH /organization. */
function useOrganizationSubmit(onSaved: (organization: Organization) => void) {
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const submit = async (candidate: UpdateOrganizationInput) => {
    setFormError(null);
    setFieldErrors({});
    const parsed = UpdateOrganizationSchema.safeParse(candidate);
    if (!parsed.success) {
      setFieldErrors(zodFieldErrors(parsed.error));
      setFormError(ptBR.errors.validationFailed);
      return;
    }
    if (Object.keys(parsed.data).length === 0) {
      setFormError(ptBR.admin.organization.noChanges);
      return;
    }
    setSubmitting(true);
    try {
      onSaved(await organizationApi.update(parsed.data));
    } catch (err) {
      const feedback = apiErrorFeedback(err);
      setFormError(feedback.message);
      setFieldErrors(feedback.fieldErrors);
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    setFormError(null);
    setFieldErrors({});
  };

  return { submitting, formError, fieldErrors, submit, reset };
}

function DrawerFooter({ formId, submitting, onCancel }: { formId: string; submitting: boolean; onCancel: () => void }) {
  return (
    <>
      <Button variant="secondary" onClick={onCancel} disabled={submitting}>
        {ptBR.common.cancel}
      </Button>
      <Button type="submit" form={formId} variant="primary" loading={submitting}>
        {submitting ? ptBR.admin.organization.submitting : ptBR.admin.organization.submit}
      </Button>
    </>
  );
}

const orNull = (value: string) => (value.trim() ? value.trim() : null);

function ProfileDrawer({ open, organization, onClose, onSaved }: OrgDrawerProps) {
  const copy = ptBR.admin.organization;
  const [legalName, setLegalName] = useState(organization.legalName ?? '');
  const [document, setDocument] = useState(organization.document ?? '');
  const [timezone, setTimezone] = useState(organization.timezone);
  const [supportPhone, setSupportPhone] = useState(organization.supportPhone ?? '');
  const [supportEmail, setSupportEmail] = useState(organization.supportEmail ?? '');
  const { submitting, formError, fieldErrors, submit, reset } = useOrganizationSubmit(onSaved);

  const close = () => {
    if (submitting) return;
    setLegalName(organization.legalName ?? '');
    setDocument(organization.document ?? '');
    setTimezone(organization.timezone);
    setSupportPhone(organization.supportPhone ?? '');
    setSupportEmail(organization.supportEmail ?? '');
    reset();
    onClose();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const candidate: UpdateOrganizationInput = {};
    if (orNull(legalName) !== organization.legalName) candidate.legalName = orNull(legalName);
    if (orNull(document) !== organization.document) candidate.document = orNull(document);
    if (timezone !== organization.timezone) candidate.timezone = timezone;
    if (orNull(supportPhone) !== organization.supportPhone) candidate.supportPhone = orNull(supportPhone);
    if (orNull(supportEmail) !== organization.supportEmail) candidate.supportEmail = orNull(supportEmail);
    void submit(candidate);
  };

  const timezones = TIMEZONES.includes(organization.timezone) ? TIMEZONES : [organization.timezone, ...TIMEZONES];

  return (
    <Drawer
      open={open}
      title={copy.profileDrawerTitle}
      closeLabel={ptBR.common.close}
      onClose={close}
      footer={<DrawerFooter formId="organization-profile-form" submitting={submitting} onCancel={close} />}
    >
      <form id="organization-profile-form" onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        {formError && <FormAlert message={formError} />}
        <Input
          label={copy.fields.legalName}
          value={legalName}
          onChange={(event) => setLegalName(event.target.value)}
          error={fieldErrors.legalName}
          autoFocus
        />
        <Input
          label={copy.fields.document}
          value={document}
          onChange={(event) => setDocument(event.target.value)}
          error={fieldErrors.document}
          inputMode="numeric"
        />
        <Input
          type="tel"
          label={copy.fields.supportPhone}
          value={supportPhone}
          onChange={(event) => setSupportPhone(event.target.value)}
          error={fieldErrors.supportPhone}
        />
        <Input
          type="email"
          label={copy.fields.supportEmail}
          value={supportEmail}
          onChange={(event) => setSupportEmail(event.target.value)}
          error={fieldErrors.supportEmail}
        />
        <Select
          label={copy.fields.timezone}
          value={timezone}
          onChange={(event) => setTimezone(event.target.value)}
          error={fieldErrors.timezone}
        >
          {timezones.map((tz) => (
            <option key={tz} value={tz}>
              {tz}
            </option>
          ))}
        </Select>
      </form>
    </Drawer>
  );
}
