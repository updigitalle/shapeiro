import type { BodySite } from '@shapeiro/contracts';

/**
 * O professor digita só os números; ao sair do campo a vírgula entra sozinha.
 * A altura aparece em metros (a API recebe centímetros).
 */
export type MaskKind = 'weight' | 'height' | 'systolic' | 'diastolic' | 'bodyFat' | 'skinfold' | BodySite;

/** Maior valor plausível sem vírgula; acima dele, o último dígito é o decimal. */
const MAX: Record<Exclude<MaskKind, 'height' | 'systolic' | 'diastolic'>, number> = {
  weight: 300, bodyFat: 70, skinfold: 80,
  NECK: 70, SHOULDERS: 180, CHEST: 180, WAIST: 200, ABDOMEN: 200, HIPS: 200,
  ARM_RELAXED_RIGHT: 70, ARM_RELAXED_LEFT: 70, ARM_FLEXED_RIGHT: 70, ARM_FLEXED_LEFT: 70,
  FOREARM_RIGHT: 50, FOREARM_LEFT: 50, THIGH_RIGHT: 100, THIGH_LEFT: 100, CALF_RIGHT: 70, CALF_LEFT: 70,
};

const toNumber = (value: string): number | null => {
  const clean = value.trim().replace(',', '.');
  const n = clean ? Number(clean) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
};
const br = (n: number) => String(n).replace('.', ',');

export function heightToCm(value: string | undefined): number | null {
  const n = toNumber(value ?? '');
  return n === null ? null : n <= 2.5 ? Math.round(n * 1000) / 10 : n;
}

export const formatHeight = (cm: number): string =>
  (cm / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 3 });

export function autoFormat(kind: MaskKind, value: string): string {
  const n = toNumber(value);
  if (n === null) return value;
  const typedSeparator = /[.,]/.test(value);
  if (kind === 'height') {
    // 1,7 · 17 · 170 · 1755: fica a leitura que dá uma altura possível
    const metres = [n, n / 10, n / 100, n / 1000].find((m) => m >= 0.8 && m <= 2.5);
    return metres === undefined ? value : formatHeight(Math.round(metres * 1000) / 10);
  }
  if (typedSeparator) return value.trim().replace('.', ',');
  if (kind === 'systolic') return n < 30 ? String(n * 10) : value;
  if (kind === 'diastolic') return n < 20 ? String(n * 10) : value;
  if (n <= MAX[kind]) return value;
  const shifted = [n / 10, ...(kind === 'weight' ? [n / 100] : [])].find((v) => v <= MAX[kind]);
  return shifted === undefined ? value : br(shifted);
}

/** Para o onBlur do campo: só grava se a formatação mudou alguma coisa. */
export const blurFormat = (kind: MaskKind, value: string | undefined, apply: (next: string) => void) => () => {
  const next = autoFormat(kind, value ?? '');
  if (next !== (value ?? '')) apply(next);
};
