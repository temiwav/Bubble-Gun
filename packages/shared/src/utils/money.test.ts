import { describe, expect, it } from 'vitest';
import { formatNaira } from './money.js';
import { moneySchema, minOrderQuantitySchema } from '../schemas/common.js';

describe('formatNaira', () => {
  it('formats decimal strings as NGN', () => {
    expect(formatNaira('75000.5')).toContain('75,000.50');
    expect(formatNaira('75000.5')).toMatch(/₦|NGN/);
  });

  it('rejects non-numeric input', () => {
    expect(() => formatNaira('abc')).toThrow(TypeError);
  });
});

describe('moneySchema', () => {
  it('accepts decimal strings with up to 2 decimals', () => {
    expect(moneySchema.safeParse('1500.00').success).toBe(true);
    expect(moneySchema.safeParse('1500').success).toBe(true);
  });

  it('rejects negatives, floats beyond 2dp and numbers', () => {
    expect(moneySchema.safeParse('-1').success).toBe(false);
    expect(moneySchema.safeParse('1.005').success).toBe(false);
    expect(moneySchema.safeParse(10).success).toBe(false);
  });
});

describe('minOrderQuantitySchema', () => {
  it('requires a positive integer', () => {
    expect(minOrderQuantitySchema.parse('10')).toBe(10);
    expect(minOrderQuantitySchema.safeParse(0).success).toBe(false);
    expect(minOrderQuantitySchema.safeParse(2.5).success).toBe(false);
  });
});
