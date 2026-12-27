import { describe, expect, it } from 'vitest';
import { autoFormat, formatHeight, heightToCm } from './assessment-mask';

describe('vírgula automática nos campos da avaliação', () => {
  it('altura aparece em metros e vale em centímetros', () => {
    for (const typed of ['170', '1,70', '1.7', '17']) expect(autoFormat('height', typed)).toBe('1,70');
    expect(autoFormat('height', '1755')).toBe('1,755');
    expect(autoFormat('height', '5')).toBe('5');
    expect(heightToCm('1,70')).toBe(170);
    expect(heightToCm('170')).toBe(170);
    expect(heightToCm('1,755')).toBe(175.5);
    expect(heightToCm('')).toBeNull();
    expect(formatHeight(175)).toBe('1,75');
  });
  it('põe a vírgula quando o número passa do possível para aquela medida', () => {
    expect(autoFormat('weight', '825')).toBe('82,5');
    expect(autoFormat('weight', '105')).toBe('105');
    expect(autoFormat('ARM_RELAXED_RIGHT', '325')).toBe('32,5');
    expect(autoFormat('WAIST', '855')).toBe('85,5');
    expect(autoFormat('WAIST', '1025')).toBe('102,5');
    expect(autoFormat('WAIST', '155')).toBe('155');
    expect(autoFormat('skinfold', '125')).toBe('12,5');
    expect(autoFormat('bodyFat', '225')).toBe('22,5');
  });
  it('não mexe no que já veio com vírgula, no que é texto ou no que não dá para adivinhar', () => {
    expect(autoFormat('skinfold', '7,5')).toBe('7,5');
    expect(autoFormat('WAIST', '85.5')).toBe('85,5');
    expect(autoFormat('WAIST', 'abc')).toBe('abc');
    expect(autoFormat('WAIST', '9999')).toBe('9999');
    expect(autoFormat('WAIST', '')).toBe('');
  });
  it('pressão no jeito falado ("12 por 8") vira 120 e 80', () => {
    expect(autoFormat('systolic', '12')).toBe('120');
    expect(autoFormat('diastolic', '8')).toBe('80');
    expect(autoFormat('systolic', '130')).toBe('130');
    expect(autoFormat('diastolic', '85')).toBe('85');
  });
});
