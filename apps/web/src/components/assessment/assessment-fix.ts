import type { BodySite, ConsistencyAlert, VitalCode } from '@shapeiro/contracts';

/** Para onde o botão "Corrigir" de um aviso leva: o passo e o campo (data-testid, na ordem de preferência). */
export type Fix = { step: 'anamnese' | 'basicos' | 'gordura' | 'perimetros'; fields: string[]; site?: BodySite };

export function vitalFix(code: VitalCode, parq: Array<boolean | null>): Fix {
  if (code === 'PARQ_YES') return { step: 'anamnese', fields: [`parq-yes-${parq.indexOf(true)}`] };
  return { step: 'basicos', fields: [code.startsWith('BP_') ? 'assessment-systolic' : 'assessment-heartRate'] };
}

export function consistencyFix({ code, site }: ConsistencyAlert): Fix {
  if (site) return { step: 'perimetros', site, fields: [`measure-${site}`] };
  if (code === 'WEIGHT_JUMP') return { step: 'basicos', fields: ['assessment-weight'] };
  if (code === 'HEIGHT_CHANGED') return { step: 'basicos', fields: ['assessment-height'] };
  if (code === 'PROTOCOL_CHANGED') return { step: 'gordura', fields: ['assessment-protocol'] };
  return { step: 'gordura', fields: ['skinfold-first', 'assessment-bodyfat', 'assessment-protocol'] };
}
