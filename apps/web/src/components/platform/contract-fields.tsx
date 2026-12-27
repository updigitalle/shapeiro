'use client';

import { CONTRACT_MONTHS, WHATSAPP_ADDON_CENTS, type PlatformAcademy, type PlatformPlan } from '@shapeiro/contracts';
import { ChevronDownIcon, Input, Select, STAT_NUMBER, Switch, type SelectProps } from '@shapeiro/ui';
import { ptBR } from '../../i18n';
import { fillTemplate } from '../../lib/i18n-format';
import { isFixed, planRange, previewContract, TRIAL_OPTIONS, type ContractErrors, type ContractForm } from './contract-terms';
import { day, money, moneyShort } from './platform-parts';

const copy = ptBR.platform.contract;
const DUE_DAYS = Array.from({ length: 28 }, (_, i) => String(i + 1));

interface FieldsProps {
  form: ContractForm;
  onChange: (change: Partial<ContractForm>) => void;
  errors: ContractErrors;
  plans: PlatformPlan[];
  /** A academia que está sendo editada; sem ela é um contrato novo. */
  academy?: PlatformAcademy;
}

function Choice({ children, ...props }: SelectProps) {
  return (
    <div className="relative">
      <Select className="cursor-pointer pr-10" {...props}>{children}</Select>
      <span aria-hidden="true" className="pointer-events-none absolute right-3.5 top-[45px] -translate-y-1/2 text-[var(--shapeiro-ink-muted)]"><ChevronDownIcon size={15} /></span>
    </div>
  );
}

function PlanChoice({ form, onChange, errors, plans, academy }: FieldsProps) {
  const chosen = plans.find((p) => p.id === form.planId);
  const small = academy && chosen?.maxMembers && academy.activeMembers > chosen.maxMembers;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-[13px] font-medium text-[var(--shapeiro-ink-soft)]">{copy.plan}</legend>
      <div className="grid gap-2 min-[460px]:grid-cols-2">
        {plans.map((p) => {
          const on = p.id === form.planId;
          // Quem já está no plano continua com o preço do dia do contrato.
          const price = academy?.plan?.id === p.id && p.priceCents !== null ? academy.basePriceCents : p.priceCents;
          return (
            <label key={p.id} data-testid={`plan-${p.id}`}
              className={`relative flex min-h-[88px] cursor-pointer flex-col justify-between gap-2 rounded-[18px] border p-3.5 transition-colors has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--shapeiro-ink)] ${on
                ? 'border-[var(--shapeiro-brand)] bg-[var(--shapeiro-brand-soft)]' : 'border-[var(--shapeiro-border)] hover:border-[var(--shapeiro-border-strong)]'}`}>
              <input type="radio" name="planId" value={p.id} checked={on} className="sr-only"
                onChange={() => onChange({ planId: p.id, months: form.months || '12' })} />
              <span>
                <span className="block text-[15px] font-semibold leading-tight">{p.name}</span>
                <span className="mt-0.5 block text-[13px] text-[var(--shapeiro-ink-muted)]">{planRange(plans, p)}</span>
              </span>
              <span className="text-[14px] font-medium tabular-nums">{price === null ? copy.typedPrice : `${moneyShort(price)} ${copy.perMonth}`}</span>
            </label>
          );
        })}
      </div>
      {errors.planId && <p role="alert" className="text-[12px] text-[var(--shapeiro-accent)]">{errors.planId}</p>}
      {small && <p className="text-[13px] text-[var(--shapeiro-accent)]">{fillTemplate(copy.tooSmall, { count: academy.activeMembers })}</p>}
    </fieldset>
  );
}

/** Plano, WhatsApp, desconto, teste, prazo e vencimento. */
export function ContractFields(props: FieldsProps) {
  const { form, onChange, errors, plans, academy } = props;
  const field = (key: 'price' | 'memberLimit' | 'discount' | 'trialDays' | 'graceDays') => ({
    name: key, value: form[key], onChange: (e: { target: { value: string } }) => onChange({ [key]: e.target.value }) });
  const select = (key: 'months' | 'trial' | 'dueDay' | 'discountType') => ({
    name: key, value: form[key], onChange: (e: { target: { value: string } }) => onChange({ [key]: e.target.value }) });
  const testing = academy?.trialUntil;
  return (
    <div className="flex flex-col gap-5">
      <PlanChoice {...props} />
      {!isFixed(plans.find((p) => p.id === form.planId)) && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label={copy.price} inputMode="decimal" placeholder="599,00" {...field('price')} error={errors.price} />
          <Input label={copy.memberLimit} inputMode="numeric" hint={copy.memberLimitHint} {...field('memberLimit')} error={errors.memberLimit} />
        </div>
      )}

      <div className="flex items-start justify-between gap-4 rounded-[18px] border border-[var(--shapeiro-border)] p-3.5">
        <div className="min-w-0">
          <p className="text-[14.5px] font-semibold">{copy.whatsapp}</p>
          <p className="mt-0.5 text-[13px] leading-snug text-[var(--shapeiro-ink-muted)]">{fillTemplate(copy.whatsappHint, { price: moneyShort(WHATSAPP_ADDON_CENTS) })}</p>
        </div>
        <Switch checked={form.whatsapp} label={copy.whatsappSwitch} onCheckedChange={(whatsapp) => onChange({ whatsapp })} data-testid="whatsapp-addon" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Choice label={copy.discount} {...select('discountType')}>
          <option value="NONE">{copy.discountNone}</option><option value="PERCENT">{copy.discountPercent}</option><option value="AMOUNT">{copy.discountAmount}</option>
        </Choice>
        {form.discountType !== 'NONE' && (
          <Input label={form.discountType === 'PERCENT' ? copy.percentLabel : copy.amountLabel} inputMode="decimal"
            placeholder={form.discountType === 'PERCENT' ? '10' : '30,00'} {...field('discount')} error={errors.discount} />
        )}
        <Choice label={copy.trial} hint={testing ? fillTemplate(copy.trialRunning, { date: day(testing) }) : copy.trialHint} {...select('trial')}>
          {academy && <option value="KEEP">{testing ? copy.trialKeep : copy.trialNone}</option>}
          {(!academy || testing) && <option value="0">{testing ? copy.trialEnd : copy.trialNone}</option>}
          {TRIAL_OPTIONS.map((d) => <option key={d} value={d}>{fillTemplate(copy.trialDays, { days: d })}</option>)}
          <option value="OTHER">{copy.trialOther}</option>
        </Choice>
        {form.trial === 'OTHER' && <Input label={copy.trialCustom} inputMode="numeric" placeholder="45" {...field('trialDays')} error={errors.trialDays} />}
        <Choice label={copy.months} hint={academy?.contract ? fillTemplate(copy.renews, { date: day(academy.contract.endsOn) }) : copy.monthsHint} {...select('months')}>
          {!form.months && <option value="">{copy.monthsNone}</option>}
          {CONTRACT_MONTHS.map((m) => <option key={m} value={m}>{fillTemplate(copy.monthsOption, { count: m })}</option>)}
        </Choice>
        <Choice label={copy.dueDay} {...select('dueDay')}>{DUE_DAYS.map((d) => <option key={d} value={d}>{fillTemplate(copy.dueDayOption, { day: d })}</option>)}</Choice>
        <Input label={copy.graceDays} type="number" min={0} max={60} required {...field('graceDays')} />
      </div>
    </div>
  );
}

/** Quanto fica por mês e quando começa a cobrar, atualizado a cada escolha. */
export function ContractSummary({ form, plans, academy }: Omit<FieldsProps, 'onChange' | 'errors'>) {
  const p = previewContract(form, plans, academy);
  const lines = p && [
    { label: p.plan ? `${copy.planLine} ${p.plan.name}` : copy.price, value: money(p.baseCents) },
    ...(form.whatsapp ? [{ label: copy.whatsapp, value: p.whatsappCents ? `+ ${money(p.whatsappCents)}` : copy.included }] : []),
    ...(p.discountCents ? [{ label: copy.discount, value: fillTemplate(copy.minus, { price: money(p.discountCents) }) }] : []),
  ];
  return (
    <section aria-label={copy.summary} aria-live="polite" data-testid="contract-summary" className="rounded-[18px] bg-[var(--shapeiro-field)] p-4">
      {!p || !lines ? <p className="text-[14px] text-[var(--shapeiro-ink-muted)]">{copy.summaryEmpty}</p> : (
        <>
          <dl className="flex flex-col gap-1.5 text-[14px]">
            {lines.map((l) => (
              <div key={l.label} className="flex items-baseline justify-between gap-4">
                <dt className="min-w-0 text-[var(--shapeiro-ink-soft)]">{l.label}</dt><dd className="shrink-0 tabular-nums">{l.value}</dd>
              </div>
            ))}
            <div className="mt-1.5 flex items-baseline justify-between gap-4 border-t border-[var(--shapeiro-border)] pt-3">
              <dt className="font-semibold">{copy.total}</dt><dd className={`${STAT_NUMBER} text-[28px]`} data-testid="contract-total">{money(p.totalCents)}</dd>
            </div>
          </dl>
          <p className="mt-2 text-[13px] leading-snug text-[var(--shapeiro-ink-muted)]">
            {p.trialUntil && `${fillTemplate(copy.summaryTrial, { date: day(p.trialUntil) })} `}
            {p.totalCents === 0 ? copy.summaryFree : (!academy || p.trialUntil) && fillTemplate(copy.summaryFirst, { date: day(p.firstDue) })}
          </p>
        </>
      )}
    </section>
  );
}
