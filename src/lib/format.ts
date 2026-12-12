const SUPERS: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '-': '⁻',
  '+': '⁺',
};

export function superscript(n: number): string {
  return String(n)
    .split('')
    .map((ch) => SUPERS[ch] ?? ch)
    .join('');
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function trimZeros(text: string): string {
  if (!text.includes('.')) return text;
  return text.replace(/0+$/, '').replace(/\.$/, '');
}

/** Plain-text scientific notation with a real superscript. */
export function scientificText(mantissa: number, exponent: number, decimals = 2): string {
  const fixed = Math.abs(mantissa).toFixed(decimals);
  const sign = mantissa < 0 ? '-' : '';
  return `${sign}${fixed} × 10${superscript(exponent)}`;
}

function roundToPlace(value: number, place: number): number {
  const factor = 10 ** place;
  if (!Number.isFinite(factor) || factor === 0) return value;
  return Math.round((value + Number.EPSILON) / factor) * factor;
}

function fixedForPlace(value: number, place: number): string {
  if (place >= 0) {
    return String(roundToPlace(value, place));
  }
  const decimals = Math.min(15, -place);
  const text = value.toFixed(decimals);
  return Number(text) === 0 ? (0).toFixed(decimals) : text;
}

function significantDecimalsForUncertainty(uncertainty: number): {
  sig: number;
  place: number;
  rounded: number;
} {
  const abs = Math.abs(uncertainty);
  const exponent = Math.floor(Math.log10(abs) + 1e-12);
  const leading = abs / 10 ** exponent;
  const sig = leading < 3 ? 2 : 1;
  const rounded = Number(abs.toPrecision(sig));
  const roundedExponent = Math.floor(Math.log10(rounded) + 1e-12);
  return {
    sig,
    place: roundedExponent - (sig - 1),
    rounded,
  };
}

export interface FormattedMeasurement {
  plain: string;
  tex: string;
  valuePlain: string;
  uncertaintyPlain: string;
  exponent?: number;
}

/**
 * Formats a value and uncertainty together. The uncertainty determines the
 * last retained digit: two significant digits when it begins with 1 or 2,
 * otherwise one. This is the usual laboratory-report convention.
 */
export function formatMeasurement(
  value: number,
  uncertainty: number | null | undefined,
): FormattedMeasurement {
  if (!isFiniteNumber(value)) {
    return {
      plain: '—',
      tex: '\\text{—}',
      valuePlain: '—',
      uncertaintyPlain: '—',
    };
  }

  if (!isFiniteNumber(uncertainty) || uncertainty <= 0) {
    const plain = formatNumber(value, 4);
    return {
      plain,
      tex: formatNumberTex(value, 4),
      valuePlain: plain,
      uncertaintyPlain: '—',
    };
  }

  const { place, rounded } = significantDecimalsForUncertainty(uncertainty);
  const roundedValue = roundToPlace(value, place);
  const roundedUnc = rounded;
  const absValue = Math.abs(roundedValue);
  const valueExponent = absValue > 0 ? Math.floor(Math.log10(absValue) + 1e-12) : 0;
  const useScientific =
    absValue >= 1e6 ||
    (absValue > 0 && absValue < 1e-4) ||
    place >= 3 ||
    place <= -5;

  if (useScientific) {
    let exponent = valueExponent;
    let decimals = Math.max(0, Math.min(12, exponent - place));
    let mantissaValue = roundedValue / 10 ** exponent;
    let mantissaUnc = roundedUnc / 10 ** exponent;

    // Rounding can turn 9.99 into 10.0; shift to the next power of ten.
    if (Math.abs(mantissaValue) >= 10 - 1e-9) {
      exponent += 1;
      decimals = Math.max(0, Math.min(12, exponent - place));
      mantissaValue = roundedValue / 10 ** exponent;
      mantissaUnc = roundedUnc / 10 ** exponent;
    }

    const valueText = Math.abs(mantissaValue).toFixed(decimals);
    const uncText = Math.abs(mantissaUnc).toFixed(decimals);
    const sign = mantissaValue < 0 ? '-' : '';
    const plain = `(${sign}${valueText} ± ${uncText}) × 10${superscript(exponent)}`;
    const tex = `\\left(${sign}${valueText} \\pm ${uncText}\\right)\\times10^{${exponent}}`;
    return {
      plain,
      tex,
      valuePlain: `${sign}${valueText}`,
      uncertaintyPlain: uncText,
      exponent,
    };
  }

  const valueText = fixedForPlace(Math.abs(roundedValue), place);
  const uncText = fixedForPlace(roundedUnc, place);
  const sign = roundedValue < 0 ? '-' : '';
  return {
    plain: `${sign}${valueText} ± ${uncText}`,
    tex: `${sign}${valueText} \\pm ${uncText}`,
    valuePlain: `${sign}${valueText}`,
    uncertaintyPlain: uncText,
  };
}

/** Four or five sensible significant figures, scientific where needed. */
export function formatNumber(value: number, sig = 4): string {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e6 || abs < 1e-4) {
    const exponent = Math.floor(Math.log10(abs));
    const decimals = Math.max(0, sig - 1);
    return scientificText(value / 10 ** exponent, exponent, decimals);
  }
  const magnitude = Math.floor(Math.log10(abs));
  const decimals = Math.max(0, sig - 1 - magnitude);
  return trimZeros(value.toFixed(Math.min(12, decimals)));
}

export function formatNumberTex(value: number, sig = 4): string {
  if (!Number.isFinite(value)) return '\\text{—}';
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e6 || abs < 1e-4) {
    const exponent = Math.floor(Math.log10(abs));
    const decimals = Math.max(0, sig - 1);
    const mantissa = (value / 10 ** exponent).toFixed(decimals);
    return `${mantissa}\\times10^{${exponent}}`;
  }
  return formatNumber(value, sig).replace('-', '-');
}

export function formatR2(value: number | null | undefined): string {
  if (!isFiniteNumber(value)) return '—';
  return formatNumber(value, 4);
}

export function formatTickValue(value: number, step: number): string {
  if (!Number.isFinite(value)) return '';
  if (Math.abs(value) < 1e-12) return '0';
  const absValue = Math.abs(value);
  if (absValue >= 1e5 || absValue < 1e-4 || !Number.isFinite(step) || step <= 0) {
    const exponent = Math.floor(Math.log10(absValue));
    const mantissa = value / 10 ** exponent;
    const decimals = Math.min(3, Math.max(0, 2));
    let text = mantissa.toFixed(decimals).replace(/\.?0+$/, '');
    if (text === '' || text === '-') text = '0';
    return `${text}×10${superscript(exponent)}`;
  }
  const safeStep = Math.abs(step);
  const stepExponent = Math.floor(Math.log10(safeStep) + 1e-12);
  const stepMantissa = safeStep / 10 ** stepExponent;
  const decimals = Math.min(
    8,
    Math.max(0, -stepExponent) + (Math.abs(stepMantissa - 2.5) < 1e-9 ? 1 : 0),
  );
  let text = value.toFixed(decimals);
  if (text.startsWith('-0') && Number(text) === 0) text = text.slice(1);
  return text;
}

/**
 * Exact-ish formatting for axis limits where we want to avoid 0.30000000004.
 */
export function formatAxisValue(value: number): string {
  if (!Number.isFinite(value)) return '—';
  const rounded = Number(value.toPrecision(8));
  return formatNumber(rounded, 6);
}

export function parseNumericInput(value: string): number | null {
  if (typeof value !== 'string') return null;
  let text = value.trim().replace(/\u2212/g, '-').replace(/\s/g, '');
  if (text === '') return null;
  // A lone decimal comma is accepted (common on European keyboards).
  if (text.includes(',') && !text.includes('.')) {
    text = text.replace(',', '.');
  }
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text)) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

export function joinLabel(name: string, unit: string): string {
  const n = name.trim();
  const u = unit.trim();
  if (n && u) return `${n} [${u}]`;
  if (u) return `[${u}]`;
  return n;
}

export function errorLabel(name: string, unit: string): string {
  const n = name.trim() || 'x';
  const u = unit.trim();
  return u ? `± ${n} [${u}]` : `± ${n}`;
}
