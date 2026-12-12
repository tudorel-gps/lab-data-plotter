import { describe, expect, it } from 'vitest';
import {
  formatMeasurement,
  formatNumber,
  formatR2,
  formatTickValue,
  joinLabel,
  parseNumericInput,
  scientificText,
} from './format';

describe('parseNumericInput', () => {
  it('accepts plain, signed, scientific and decimal-comma numbers', () => {
    expect(parseNumericInput('1.25')).toBe(1.25);
    expect(parseNumericInput(' -2,5 ')).toBe(-2.5);
    expect(parseNumericInput('1e-3')).toBe(0.001);
    expect(parseNumericInput('\u22123.5')).toBe(-3.5);
  });

  it('rejects blank and malformed values', () => {
    expect(parseNumericInput('')).toBeNull();
    expect(parseNumericInput('12 V')).toBeNull();
    expect(parseNumericInput('1.2.3')).toBeNull();
    expect(parseNumericInput('NaN')).toBeNull();
  });
});

describe('formatMeasurement', () => {
  it('uses two significant figures for uncertainties beginning with 1 or 2', () => {
    const result = formatMeasurement(1.23456, 0.023);
    expect(result.plain).toBe('1.235 ± 0.023');
    expect(result.tex).toBe('1.235 \\pm 0.023');
  });

  it('uses one significant figure for larger leading digits', () => {
    expect(formatMeasurement(1.23456, 0.056).plain).toBe('1.23 ± 0.06');
  });

  it('recomputes the decimal place after rounding the uncertainty', () => {
    expect(formatMeasurement(1.23456, 0.099).plain).toBe('1.2 ± 0.1');
  });

  it('keeps matching decimal places', () => {
    expect(formatMeasurement(12.345, 1.2).plain).toBe('12.3 ± 1.2');
  });

  it('switches to scientific notation for very large measurements', () => {
    expect(formatMeasurement(1234567, 12000).plain).toBe('(1.235 ± 0.012) × 10⁶');
  });

  it('switches to scientific notation for very small measurements', () => {
    expect(formatMeasurement(0.00001234, 0.00000012).plain).toBe('(1.234 ± 0.012) × 10⁻⁵');
  });

  it('keeps the sign of a rounded negative value once', () => {
    expect(formatMeasurement(-0.0179, 0.0175).plain).toBe('-0.018 ± 0.018');
    expect(formatMeasurement(-0.0179, 0.0175).tex).toBe('-0.018 \\pm 0.018');
    expect(formatMeasurement(-1.23456, 0.056).plain).toBe('-1.23 ± 0.06');
  });

  it('falls back to significant figures without an uncertainty', () => {
    expect(formatMeasurement(1234.567, null).plain).toBe('1235');
    expect(formatMeasurement(-0.00001234, null).plain).toBe('-1.234 × 10⁻⁵');
  });

  it('renders numpy-style non-finite values safely', () => {
    expect(formatMeasurement(Number.NaN, 0.1).plain).toBe('—');
    expect(formatMeasurement(1, Number.NaN).plain).toBe('1');
  });
});

describe('number and tick formatting', () => {
  it('formats significant figures without needless zeros', () => {
    expect(formatNumber(0.99974)).toBe('0.9997');
    expect(formatNumber(1000, 3)).toBe('1000');
    expect(formatNumber(1e7, 3)).toBe('1.00 × 10⁷');
  });

  it('formats large and small tick values compactly', () => {
    expect(formatTickValue(0.2, 0.1)).toBe('0.2');
    expect(formatTickValue(2.5, 2.5)).toBe('2.5');
    expect(formatTickValue(7.5, 2.5)).toBe('7.5');
    expect(formatTickValue(0.25, 0.25)).toBe('0.25');
    expect(formatTickValue(100000, 10000)).toBe('1×10⁵');
    expect(scientificText(-1.5, 3, 1)).toBe('-1.5 × 10³');
  });

  it('formats R² with four significant figures', () => {
    expect(formatR2(0.987654)).toBe('0.9877');
    expect(formatR2(null)).toBe('—');
  });
});

describe('labels', () => {
  it('joins names and units without redundant brackets', () => {
    expect(joinLabel('U', 'V')).toBe('U [V]');
    expect(joinLabel('', 'V')).toBe('[V]');
    expect(joinLabel('U', '')).toBe('U');
    expect(joinLabel('', '')).toBe('');
  });
});
