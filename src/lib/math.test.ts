import { describe, expect, it } from 'vitest';
import { performFit } from './math';
import type { FitPoint } from '../types';

function successful(result: ReturnType<typeof performFit>) {
  if (!result.ok) throw new Error(result.error);
  return result;
}

describe('linear least squares', () => {
  it('recovers a perfect line and its R²', () => {
    const result = successful(
      performFit('linear', [
        { x: 1, y: 2 },
        { x: 2, y: 4 },
        { x: 3, y: 6 },
      ]),
    );
    expect(result.coefficients.a).toBeCloseTo(2, 12);
    expect(result.coefficients.b).toBeCloseTo(0, 12);
    expect(result.uncertainties.a).toBeCloseTo(0, 12);
    expect(result.uncertainties.b).toBeCloseTo(0, 12);
    expect(result.rSquared).toBeCloseTo(1, 12);
    expect(result.weighted).toBe(false);
  });

  it('computes the ordinary slope, intercept, uncertainties and R²', () => {
    const result = successful(
      performFit('linear', [
        { x: 1, y: 1 },
        { x: 2, y: 3 },
        { x: 3, y: 4 },
      ]),
    );
    expect(result.coefficients.a).toBeCloseTo(1.5, 12);
    expect(result.coefficients.b).toBeCloseTo(-1 / 3, 12);
    expect(result.rSquared).toBeCloseTo(1 - 0.1666666666667 / 4.6666666666667, 10);
    expect(result.uncertainties.a).toBeCloseTo(Math.sqrt(1 / 12), 10);
    expect(result.uncertainties.b).toBeCloseTo(Math.sqrt(7 / 18), 10);
    expect(result.pointsUsed).toBe(3);
    expect(result.dof).toBe(1);
  });

  it('uses y-errors when every point has a positive error', () => {
    const result = successful(
      performFit('linear', [
        { x: 1, y: 1, yErr: 1 },
        { x: 2, y: 3, yErr: 1 },
        { x: 3, y: 4, yErr: 1 },
      ]),
    );
    expect(result.weighted).toBe(true);
    expect(result.coefficients.a).toBeCloseTo(1.5, 12);
    expect(result.coefficients.b).toBeCloseTo(-1 / 3, 12);
    expect(result.uncertainties.a).toBeCloseTo(Math.sqrt(0.5), 12);
    expect(result.uncertainties.b).toBeCloseTo(Math.sqrt(7 / 3), 12);
  });

  it('falls back to unweighted when only some y-errors are present', () => {
    const result = successful(
      performFit('linear', [
        { x: 1, y: 1, yErr: 0.2 },
        { x: 2, y: 3 },
        { x: 3, y: 4, yErr: 0.2 },
      ]),
    );
    expect(result.weighted).toBe(false);
    expect(result.warnings.join(' ')).toMatch(/unweighted/i);
  });

  it('does not invent uncertainties from two points', () => {
    const result = successful(
      performFit('linear', [
        { x: 0, y: 1 },
        { x: 1, y: 3 },
      ]),
    );
    expect(result.coefficients.a).toBeCloseTo(2, 12);
    expect(result.uncertainties.a).toBeNull();
    expect(result.uncertainties.b).toBeNull();
    expect(result.warnings.join(' ')).toMatch(/three points/i);
  });

  it('reports identical x values as an error', () => {
    const result = performFit('linear', [
      { x: 1, y: 1 },
      { x: 1, y: 2 },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/x values/i);
  });

  it('requires at least two points', () => {
    const result = performFit('linear', [{ x: 1, y: 1 }]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/two complete/i);
  });
});

describe('proportional fit', () => {
  it('fits y = ax through the origin', () => {
    const result = successful(
      performFit('proportional', [
        { x: 1, y: 2 },
        { x: 2, y: 4 },
        { x: 3, y: 6 },
      ]),
    );
    expect(result.coefficients.a).toBeCloseTo(2, 12);
    expect(result.rSquared).toBeCloseTo(1, 12);
  });
});

describe('linearised models', () => {
  it('fits an exponential y = A exp(bx)', () => {
    const points: FitPoint[] = [0, 1, 2, 3].map((x) => ({ x, y: 3 * Math.exp(0.5 * x) }));
    const result = successful(performFit('exponential', points));
    expect(result.coefficients.A).toBeCloseTo(3, 10);
    expect(result.coefficients.b).toBeCloseTo(0.5, 10);
    expect(result.rSquared).toBeCloseTo(1, 10);
    expect(result.uncertainties.A).not.toBeNull();
  });

  it('fits a power law y = A x^b', () => {
    const points: FitPoint[] = [1, 2, 3, 4].map((x) => ({ x, y: 2 * x ** 1.5 }));
    const result = successful(performFit('power', points));
    expect(result.coefficients.A).toBeCloseTo(2, 10);
    expect(result.coefficients.b).toBeCloseTo(1.5, 10);
    expect(result.rSquared).toBeCloseTo(1, 10);
  });

  it('fits a logarithm y = a ln x + b', () => {
    const points: FitPoint[] = [1, 2, 3, 4, 5].map((x) => ({ x, y: 2 * Math.log(x) + 1 }));
    const result = successful(performFit('logarithmic', points));
    expect(result.coefficients.a).toBeCloseTo(2, 10);
    expect(result.coefficients.b).toBeCloseTo(1, 10);
    expect(result.rSquared).toBeCloseTo(1, 10);
  });

  it('drops points outside the model domain with a warning', () => {
    const result = successful(
      performFit('exponential', [
        { x: 0, y: 2 },
        { x: 1, y: 4 },
        { x: 2, y: 8 },
        { x: 3, y: -1 },
      ]),
    );
    expect(result.pointsUsed).toBe(3);
    expect(result.warnings.join(' ')).toMatch(/ignored/i);
  });

  it('weights transformed fits when y-errors are present', () => {
    const points: FitPoint[] = [0, 1, 2, 3].map((x) => ({
      x,
      y: 3 * Math.exp(0.5 * x),
      yErr: 0.05,
    }));
    const result = successful(performFit('exponential', points));
    expect(result.weighted).toBe(true);
    expect(result.uncertainties.b).not.toBeNull();
  });

  it('fails when too few valid points remain', () => {
    const result = performFit('logarithmic', [
      { x: -1, y: 1 },
      { x: 0, y: 2 },
    ]);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/x > 0/i);
  });
});
