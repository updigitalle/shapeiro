import { describe, expect, it } from 'vitest';
import { toDraft, toInput } from './assessment-draft';
import { consistencyFix, vitalFix } from './assessment-fix';

describe('altura da avaliação', () => {
  it('fora de 80 a 250 cm é recusada antes de salvar', () => {
    const draft = { ...toDraft(null, 'MALE'), height: '17' };
    expect(toInput(draft)).toContain('0,80 e 2,50');
    expect(typeof toInput({ ...draft, height: '170' })).toBe('object');
  });
});

describe('para onde o botão Corrigir leva', () => {
  it('diferença entre lados e salto de medida vão ao campo do perímetro', () => {
    expect(consistencyFix({ code: 'SIDE_GAP', tone: 'warning', site: 'ARM_FLEXED_RIGHT' }))
      .toEqual({ step: 'perimetros', site: 'ARM_FLEXED_RIGHT', fields: ['measure-ARM_FLEXED_RIGHT'] });
    expect(consistencyFix({ code: 'MEASURE_JUMP', tone: 'warning', site: 'WAIST' }).fields).toEqual(['measure-WAIST']);
  });
  it('peso, altura e gordura vão ao passo certo', () => {
    expect(consistencyFix({ code: 'WEIGHT_JUMP', tone: 'warning' })).toEqual({ step: 'basicos', fields: ['assessment-weight'] });
    expect(consistencyFix({ code: 'HEIGHT_CHANGED', tone: 'warning' })).toEqual({ step: 'basicos', fields: ['assessment-height'] });
    expect(consistencyFix({ code: 'BODY_FAT_JUMP', tone: 'warning' }).step).toBe('gordura');
    expect(consistencyFix({ code: 'PROTOCOL_CHANGED', tone: 'info' }).fields).toEqual(['assessment-protocol']);
  });
  it('PAR-Q aponta a primeira pergunta com sim; pressão e pulso apontam o campo', () => {
    expect(vitalFix('PARQ_YES', [false, null, true, true])).toEqual({ step: 'anamnese', fields: ['parq-yes-2'] });
    expect(vitalFix('BP_HIGH', [])).toEqual({ step: 'basicos', fields: ['assessment-systolic'] });
    expect(vitalFix('HR_LOW', [])).toEqual({ step: 'basicos', fields: ['assessment-heartRate'] });
  });
});
