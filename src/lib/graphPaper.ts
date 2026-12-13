import type { FitPoint, PaperSettings } from '../types';
import { superscript } from './format';
import { paperPhysicalSize } from './storage';

export interface AxisPlan {
  dataMin: number;
  dataMax: number;
  min: number;
  max: number;
  perCm: number;
  perMm: number;
  cmCount: number;
  plotMm: number;
  includedZero: boolean;
}

export interface GraphPaperPlan {
  paperWidthMm: number;
  paperHeightMm: number;
  sheetLeftMm: number;
  sheetTopMm: number;
  usableWidthMm: number;
  usableHeightMm: number;
  gridLeftMm: number;
  gridTopMm: number;
  gridWidthMm: number;
  gridHeightMm: number;
  x: AxisPlan;
  y: AxisPlan;
  warnings: string[];
}

export const GUIDE_GUTTERS = {
  left: 13,
  right: 4,
  top: 9,
  bottom: 13,
  minGrid: 30,
} as const;

function niceCandidates(): number[] {
  const values: number[] = [];
  for (let exponent = -12; exponent <= 12; exponent += 1) {
    for (const mantissa of [1, 2, 2.5, 5]) {
      values.push(mantissa * 10 ** exponent);
    }
  }
  return values.sort((a, b) => a - b);
}

const CANDIDATES = niceCandidates();

export function snapToMultiple(value: number, step: number, mode: 'floor' | 'ceil'): number {
  if (!(step > 0) || !Number.isFinite(value)) return value;
  const quotient = value / step;
  const snapped = mode === 'floor' ? Math.floor(quotient + 1e-9) : Math.ceil(quotient - 1e-9);
  return snapped * step;
}

export interface AxisScaleOptions {
  includeZero: boolean;
  capacityMm: number;
  fallback?: [number, number];
}

/**
 * Picks a nice number of units per centimetre so the data can be plotted on a
 * 1 mm grid. Axis limits are multiples of the per-cm value, so every major
 * grid line has a clean label and the graph uses whole centimetre squares.
 */
export function planAxis(
  dataMin: number,
  dataMax: number,
  options: AxisScaleOptions,
): AxisPlan {
  const { includeZero, capacityMm } = options;
  const fallback = options.fallback ?? [0, 10];
  let lo = Number.isFinite(dataMin) ? dataMin : fallback[0];
  let hi = Number.isFinite(dataMax) ? dataMax : fallback[1];
  if (lo > hi) [lo, hi] = [hi, lo];

  let includedZero = false;
  if (includeZero) {
    if (lo >= 0) {
      lo = 0;
      hi = Math.max(hi, 0);
      includedZero = true;
    } else if (hi <= 0) {
      hi = 0;
      lo = Math.min(lo, 0);
      includedZero = true;
    }
  }

  let range = hi - lo;
  if (!(range > 0)) {
    const magnitude = Math.max(Math.abs(lo), Math.abs(hi));
    const spread = magnitude > 0 ? magnitude * 0.25 : 1;
    lo -= spread;
    hi += spread;
    range = hi - lo;
    includedZero = includeZero && lo < 0 && hi > 0;
  }

  // Leave a little air on the side away from a pinned zero.
  if (lo === 0 && hi > 0) hi += range * 0.04;
  else if (hi === 0 && lo < 0) lo -= range * 0.04;
  else {
    lo -= range * 0.04;
    hi += range * 0.04;
  }

  const capacity = Math.max(GUIDE_GUTTERS.minGrid, capacityMm);
  let chosen = CANDIDATES[CANDIDATES.length - 1]!;
  let snappedMin = snapToMultiple(lo, chosen, 'floor');
  let snappedMax = snapToMultiple(hi, chosen, 'ceil');

  for (const perCm of CANDIDATES) {
    const nextMin = snapToMultiple(lo, perCm, 'floor');
    const nextMax = snapToMultiple(hi, perCm, 'ceil');
    if (nextMax <= nextMin) continue;
    const spanMm = ((nextMax - nextMin) / perCm) * 10;
    if (spanMm <= capacity + 1e-9) {
      chosen = perCm;
      snappedMin = nextMin;
      snappedMax = nextMax;
      break;
    }
  }

  if (snappedMax <= snappedMin) snappedMax = snappedMin + chosen;

  let cmCount = Math.round((snappedMax - snappedMin) / chosen);
  cmCount = Math.max(1, cmCount);
  const plotMm = cmCount * 10;

  return {
    dataMin,
    dataMax,
    min: snappedMin,
    max: snappedMax,
    perCm: chosen,
    perMm: chosen / 10,
    cmCount,
    plotMm,
    includedZero,
  };
}

export interface GraphPaperInput {
  points: FitPoint[];
  settings: PaperSettings;
  hasData: boolean;
}

export function computeGraphPaperPlan({ points, settings, hasData }: GraphPaperInput): GraphPaperPlan {
  const physical = paperPhysicalSize(settings.paper, settings.orientation);
  const warnings: string[] = [];
  const usableWidth = Math.min(physical.widthMm, Math.max(40, settings.widthMm));
  const usableHeight = Math.min(physical.heightMm, Math.max(40, settings.heightMm));
  if (usableWidth !== settings.widthMm || usableHeight !== settings.heightMm) {
    warnings.push('The usable area was limited to the selected sheet of paper.');
  }

  const capacityX = usableWidth - GUIDE_GUTTERS.left - GUIDE_GUTTERS.right;
  const capacityY = usableHeight - GUIDE_GUTTERS.top - GUIDE_GUTTERS.bottom;
  // With no measurements there is no preferred aspect ratio; keep the sample
  // grid square-ish instead of stretching one axis to fill the page.
  const balancedCapacity = Math.max(GUIDE_GUTTERS.minGrid, Math.min(capacityX, capacityY));

  let xMin = 0;
  let xMax = 10;
  let yMin = 0;
  let yMax = 10;
  if (hasData && points.length > 0) {
    xMin = Infinity;
    xMax = -Infinity;
    yMin = Infinity;
    yMax = -Infinity;
    for (const point of points) {
      xMin = Math.min(xMin, point.x - (point.xErr ?? 0));
      xMax = Math.max(xMax, point.x + (point.xErr ?? 0));
      yMin = Math.min(yMin, point.y - (point.yErr ?? 0));
      yMax = Math.max(yMax, point.y + (point.yErr ?? 0));
    }
  } else {
    warnings.push('Add data to tune the graph-paper scale to your measurements.');
  }

  const x = planAxis(xMin, xMax, {
    includeZero: settings.includeZeroX,
    capacityMm: hasData ? capacityX : balancedCapacity,
    fallback: [0, 10],
  });
  const y = planAxis(yMin, yMax, {
    includeZero: settings.includeZeroY,
    capacityMm: hasData ? capacityY : balancedCapacity,
    fallback: [0, 10],
  });

  const sheetLeft = (physical.widthMm - usableWidth) / 2;
  const sheetTop = (physical.heightMm - usableHeight) / 2;
  const gridLeft = sheetLeft + GUIDE_GUTTERS.left;
  const gridWidth = x.plotMm;
  const gridHeight = y.plotMm;
  const gridTop = sheetTop + usableHeight - GUIDE_GUTTERS.bottom - gridHeight;

  return {
    paperWidthMm: physical.widthMm,
    paperHeightMm: physical.heightMm,
    sheetLeftMm: sheetLeft,
    sheetTopMm: sheetTop,
    usableWidthMm: usableWidth,
    usableHeightMm: usableHeight,
    gridLeftMm: gridLeft,
    gridTopMm: gridTop,
    gridWidthMm: gridWidth,
    gridHeightMm: gridHeight,
    x,
    y,
    warnings,
  };
}

/** Compact, locale-independent display for scale values. */
export function formatScaleNumber(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e5 || abs < 1e-4) {
    const exponent = Math.floor(Math.log10(abs));
    const mantissa = value / 10 ** exponent;
    const decimals = Math.abs(mantissa) >= 10 - 1e-9 ? 0 : 2;
    return `${mantissa.toFixed(decimals).replace(/\.?0+$/, '')}×10${superscript(exponent)}`;
  }
  return Number(value.toPrecision(5)).toString();
}

export interface PointMm {
  x: number;
  y: number;
  /** Distance from the left edge of the grid (the x-axis minimum), in mm. */
  fromLeftMm: number;
  /** Distance from the bottom edge of the grid (the y-axis minimum), in mm. */
  fromBottomMm: number;
}

/**
 * Where each point goes on the printed grid: millimetres from the grid's
 * left and bottom edges, which are the axis minima. With 1 cm = perCm units,
 * a value v sits (v − min) / perMm mm from the edge.
 */
export function pointsInMm(plan: GraphPaperPlan, points: FitPoint[]): PointMm[] {
  return points.map((p) => ({
    x: p.x,
    y: p.y,
    fromLeftMm: (p.x - plan.x.min) / plan.x.perMm,
    fromBottomMm: (p.y - plan.y.min) / plan.y.perMm,
  }));
}
