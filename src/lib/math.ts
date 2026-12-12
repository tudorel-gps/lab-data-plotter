import type { FitModel, FitPoint } from '../types';
import { isFiniteNumber } from './format';

export interface SuccessfulFit {
  ok: true;
  model: FitModel;
  coefficients: Record<string, number>;
  uncertainties: Record<string, number | null>;
  weighted: boolean;
  rSquared: number | null;
  pointsUsed: number;
  dof: number;
  warnings: string[];
  predict: (x: number) => number;
}

export interface FailedFit {
  ok: false;
  model: FitModel;
  error: string;
  warnings: string[];
}

export type FitResult = SuccessfulFit | FailedFit;

interface CoreLinearFit {
  a: number;
  b: number;
  sigmaA: number | null;
  sigmaB: number | null;
  rSquared: number | null;
  weighted: boolean;
}

type WeightMode = 'auto' | 'weighted' | 'unweighted';

function hasUsableError(point: FitPoint): boolean {
  return isFiniteNumber(point.yErr) && point.yErr > 0;
}

function resolveWeighting(points: FitPoint[], mode: WeightMode, warnings: string[]): boolean {
  const present = points.some(hasUsableError);
  const all = points.every(hasUsableError);
  if (mode === 'weighted') {
    if (!all) throw new Error('A weighted fit needs a positive y-error on every point.');
    return true;
  }
  if (mode === 'unweighted') return false;
  if (present && !all) {
    warnings.push(
      'Some points have no y-error, so an unweighted fit was used. Add a y-error to every point for a weighted fit.',
    );
  }
  return all;
}

function assertFinitePoints(points: FitPoint[]): void {
  for (const point of points) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      throw new Error('The fit contains an invalid number.');
    }
  }
}

function weightedR2(
  points: FitPoint[],
  predictions: number[],
  weights: number[] | null,
): number | null {
  if (points.length !== predictions.length) return null;
  if (!weights) {
    const mean = points.reduce((sum, p) => sum + p.y, 0) / points.length;
    let ssTot = 0;
    let ssRes = 0;
    points.forEach((point, index) => {
      ssTot += (point.y - mean) ** 2;
      ssRes += (point.y - predictions[index]!) ** 2;
    });
    if (ssTot <= 0 || !Number.isFinite(ssTot)) return null;
    return 1 - ssRes / ssTot;
  }

  if (weights.length !== points.length) return null;
  let sumW = 0;
  let sumWY = 0;
  points.forEach((point, index) => {
    sumW += weights[index]!;
    sumWY += weights[index]! * point.y;
  });
  if (sumW <= 0) return null;
  const mean = sumWY / sumW;
  let ssTot = 0;
  let ssRes = 0;
  points.forEach((point, index) => {
    const w = weights[index]!;
    ssTot += w * (point.y - mean) ** 2;
    ssRes += w * (point.y - predictions[index]!) ** 2;
  });
  if (ssTot <= 0 || !Number.isFinite(ssTot)) return null;
  return 1 - ssRes / ssTot;
}

function originalYWeights(points: FitPoint[]): number[] | null {
  if (!points.every(hasUsableError)) return null;
  return points.map((point) => 1 / (point.yErr! ** 2));
}

function linearCore(points: FitPoint[], weighted: boolean): CoreLinearFit {
  if (points.length < 2) throw new Error('At least two data points are needed for a linear fit.');

  if (weighted) {
    let S = 0;
    let Sx = 0;
    let Sy = 0;
    let Sxx = 0;
    let Sxy = 0;
    for (const point of points) {
      if (!hasUsableError(point)) throw new Error('Missing y-error for a weighted fit.');
      const w = 1 / (point.yErr! ** 2);
      S += w;
      Sx += w * point.x;
      Sy += w * point.y;
      Sxx += w * point.x * point.x;
      Sxy += w * point.x * point.y;
    }
    const delta = S * Sxx - Sx * Sx;
    if (!(delta > 0) || !Number.isFinite(delta)) {
      throw new Error('The x values must not all be identical.');
    }
    const a = (S * Sxy - Sx * Sy) / delta;
    const b = (Sxx * Sy - Sx * Sxy) / delta;
    const varA = S / delta;
    const varB = Sxx / delta;
    return {
      a,
      b,
      sigmaA: varA >= 0 && Number.isFinite(varA) ? Math.sqrt(varA) : null,
      sigmaB: varB >= 0 && Number.isFinite(varB) ? Math.sqrt(varB) : null,
      rSquared: weightedR2(points, points.map((p) => a * p.x + b), originalYWeights(points)),
      weighted: true,
    };
  }

  const n = points.length;
  const meanX = points.reduce((sum, p) => sum + p.x, 0) / n;
  const meanY = points.reduce((sum, p) => sum + p.y, 0) / n;
  let Sxx = 0;
  let Sxy = 0;
  let Syy = 0;
  for (const point of points) {
    Sxx += (point.x - meanX) ** 2;
    Sxy += (point.x - meanX) * (point.y - meanY);
    Syy += (point.y - meanY) ** 2;
  }
  if (!(Sxx > 0) || !Number.isFinite(Sxx)) {
    throw new Error('The x values must not all be identical.');
  }
  const a = Sxy / Sxx;
  const b = meanY - a * meanX;
  const predictions = points.map((p) => a * p.x + b);
  let SSE = 0;
  points.forEach((point, index) => {
    SSE += (point.y - predictions[index]!) ** 2;
  });
  const rSquared = Syy > 0 ? 1 - SSE / Syy : null;

  let sigmaA: number | null = null;
  let sigmaB: number | null = null;
  if (n > 2) {
    const variance = SSE / (n - 2);
    if (variance >= 0 && Number.isFinite(variance)) {
      sigmaA = Math.sqrt(variance / Sxx);
      sigmaB = Math.sqrt(variance * (1 / n + meanX ** 2 / Sxx));
    }
  }

  return { a, b, sigmaA, sigmaB, rSquared, weighted: false };
}

function proportionalCore(points: FitPoint[], weighted: boolean): CoreLinearFit {
  if (points.length < 2) throw new Error('At least two data points are needed for a proportional fit.');
  let denominator = 0;
  let numerator = 0;
  let S = 0;
  for (const point of points) {
    const w = weighted ? 1 / (point.yErr! ** 2) : 1;
    if (weighted && !hasUsableError(point)) throw new Error('Missing y-error for a weighted fit.');
    denominator += w * point.x * point.x;
    numerator += w * point.x * point.y;
    S += w;
  }
  if (!(denominator > 0) || !Number.isFinite(denominator)) {
    throw new Error('The x values must not all be zero.');
  }
  const a = numerator / denominator;
  const predictions = points.map((p) => a * p.x);
  const rSquared = weightedR2(points, predictions, weighted ? originalYWeights(points) : null);

  let sigmaA: number | null = null;
  if (weighted) {
    sigmaA = Math.sqrt(1 / denominator);
  } else if (points.length > 1) {
    const SSE = points.reduce((sum, point, index) => sum + (point.y - predictions[index]!) ** 2, 0);
    const variance = SSE / (points.length - 1);
    sigmaA = variance >= 0 && Number.isFinite(variance) ? Math.sqrt(variance / denominator) : null;
  }

  return {
    a,
    b: 0,
    sigmaA: sigmaA !== null && Number.isFinite(sigmaA) ? sigmaA : null,
    sigmaB: null,
    rSquared,
    weighted,
  };
}

function prepareDomain(
  model: FitModel,
  points: FitPoint[],
  warnings: string[],
): FitPoint[] {
  const needsPositiveY = model === 'exponential' || model === 'power';
  const needsPositiveX = model === 'power' || model === 'logarithmic';
  const valid = points.filter(
    (point) => (!needsPositiveY || point.y > 0) && (!needsPositiveX || point.x > 0),
  );
  const dropped = points.length - valid.length;
  if (dropped > 0) {
    const why: string[] = [];
    if (needsPositiveY) why.push('y > 0');
    if (needsPositiveX) why.push('x > 0');
    warnings.push(
      `${dropped} point${dropped === 1 ? '' : 's'} ignored: this model requires ${why.join(' and ')}.`,
    );
  }
  if (valid.length < 2) {
    throw new Error(
      `At least two points with ${needsPositiveX && needsPositiveY ? 'x > 0 and y > 0' : needsPositiveX ? 'x > 0' : 'y > 0'} are needed for this model.`,
    );
  }
  return valid;
}

function fitExponential(points: FitPoint[], mode: WeightMode, warnings: string[]): SuccessfulFit {
  const valid = prepareDomain('exponential', points, warnings);
  const weighted = resolveWeighting(valid, mode, warnings);
  const transformed: FitPoint[] = valid.map((point) => ({
    x: point.x,
    y: Math.log(point.y),
    yErr: weighted && hasUsableError(point) ? point.yErr! / point.y : undefined,
  }));
  const core = linearCore(transformed, weighted);
  const A = Math.exp(core.b);
  const predict = (x: number) => A * Math.exp(core.a * x);
  const rSquared = weightedR2(valid, valid.map((point) => predict(point.x)), weighted ? originalYWeights(valid) : null);
  if (!weighted && valid.length <= 2) {
    warnings.push('Add at least three points to estimate fit uncertainties.');
  }
  return {
    ok: true,
    model: 'exponential',
    coefficients: { A, b: core.a },
    uncertainties: {
      A: core.sigmaB !== null ? Math.abs(A * core.sigmaB) : null,
      b: core.sigmaA,
    },
    weighted,
    rSquared,
    pointsUsed: valid.length,
    dof: valid.length - 2,
    warnings,
    predict,
  };
}

function fitPower(points: FitPoint[], mode: WeightMode, warnings: string[]): SuccessfulFit {
  const valid = prepareDomain('power', points, warnings);
  const weighted = resolveWeighting(valid, mode, warnings);
  const transformed: FitPoint[] = valid.map((point) => ({
    x: Math.log(point.x),
    y: Math.log(point.y),
    yErr: weighted && hasUsableError(point) ? point.yErr! / point.y : undefined,
  }));
  const core = linearCore(transformed, weighted);
  const A = Math.exp(core.b);
  const predict = (x: number) => (x <= 0 ? Number.NaN : A * x ** core.a);
  const rSquared = weightedR2(valid, valid.map((p) => predict(p.x)), weighted ? originalYWeights(valid) : null);
  if (!weighted && valid.length <= 2) {
    warnings.push('Add at least three points to estimate fit uncertainties.');
  }
  return {
    ok: true,
    model: 'power',
    coefficients: { A, b: core.a },
    uncertainties: {
      A: core.sigmaB !== null ? Math.abs(A * core.sigmaB) : null,
      b: core.sigmaA,
    },
    weighted,
    rSquared,
    pointsUsed: valid.length,
    dof: valid.length - 2,
    warnings,
    predict,
  };
}

function fitLogarithmic(points: FitPoint[], mode: WeightMode, warnings: string[]): SuccessfulFit {
  const valid = prepareDomain('logarithmic', points, warnings);
  const weighted = resolveWeighting(valid, mode, warnings);
  const transformed: FitPoint[] = valid.map((point) => ({
    x: Math.log(point.x),
    y: point.y,
    yErr: point.yErr,
  }));
  const core = linearCore(transformed, weighted);
  const predict = (x: number) => (x <= 0 ? Number.NaN : core.a * Math.log(x) + core.b);
  const rSquared = weightedR2(valid, valid.map((p) => predict(p.x)), weighted ? originalYWeights(valid) : null);
  if (!weighted && valid.length <= 2) {
    warnings.push('Add at least three points to estimate fit uncertainties.');
  }
  return {
    ok: true,
    model: 'logarithmic',
    coefficients: { a: core.a, b: core.b },
    uncertainties: { a: core.sigmaA, b: core.sigmaB },
    weighted,
    rSquared,
    pointsUsed: valid.length,
    dof: valid.length - 2,
    warnings,
    predict,
  };
}

/**
 * Fits a model to points. y-errors are used as weights when every point has
 * a positive y-error; otherwise the fit is unweighted.
 */
export function performFit(model: FitModel, rawPoints: FitPoint[], mode: WeightMode = 'auto'): FitResult {
  const warnings: string[] = [];
  try {
    assertFinitePoints(rawPoints);
    const points = rawPoints;
    if (points.length < 2) {
      throw new Error('Enter at least two complete (x, y) points.');
    }

    if (model === 'linear') {
      const weighted = resolveWeighting(points, mode, warnings);
      const core = linearCore(points, weighted);
      if (!weighted && points.length <= 2) {
        warnings.push('Add at least three points to estimate fit uncertainties.');
      }
      return {
        ok: true,
        model,
        coefficients: { a: core.a, b: core.b },
        uncertainties: { a: core.sigmaA, b: core.sigmaB },
        weighted,
        rSquared: core.rSquared,
        pointsUsed: points.length,
        dof: points.length - 2,
        warnings,
        predict: (x: number) => core.a * x + core.b,
      };
    }

    if (model === 'proportional') {
      const weighted = resolveWeighting(points, mode, warnings);
      const core = proportionalCore(points, weighted);
      if (!weighted && points.length <= 2) {
        warnings.push('Add more points to estimate the fit uncertainty with confidence.');
      }
      return {
        ok: true,
        model,
        coefficients: { a: core.a },
        uncertainties: { a: core.sigmaA },
        weighted,
        rSquared: core.rSquared,
        pointsUsed: points.length,
        dof: points.length - 1,
        warnings,
        predict: (x: number) => core.a * x,
      };
    }

    if (model === 'exponential') return fitExponential(points, mode, warnings);
    if (model === 'power') return fitPower(points, mode, warnings);
    return fitLogarithmic(points, mode, warnings);
  } catch (error) {
    return {
      ok: false,
      model,
      error: error instanceof Error ? error.message : 'The fit could not be calculated.',
      warnings,
    };
  }
}

export function modelDomain(model: FitModel): { minX: number } {
  if (model === 'power' || model === 'logarithmic') return { minX: 0 };
  return { minX: -Infinity };
}
