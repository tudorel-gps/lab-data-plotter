import { describe, expect, it } from 'vitest';
import { computeGraphPaperPlan, pointsInMm, planAxis, snapToMultiple } from './graphPaper';
import type { PaperSettings } from '../types';

const A4: PaperSettings = {
  paper: 'A4',
  orientation: 'portrait',
  widthMm: 180,
  heightMm: 270,
  includeZeroX: true,
  includeZeroY: true,
};

describe('planAxis', () => {
  it('chooses whole-centimetre bounds that fit the paper', () => {
    const axis = planAxis(0, 100, { includeZero: true, capacityMm: 163 });
    expect(axis.perCm).toBe(10);
    expect(axis.min).toBe(0);
    expect(axis.max).toBe(110);
    expect(axis.cmCount).toBe(11);
    expect(axis.plotMm).toBe(110);
    expect(axis.includedZero).toBe(true);
  });

  it('fits a small voltage range onto the available height', () => {
    const axis = planAxis(0, 3.52, { includeZero: true, capacityMm: 248 });
    expect(axis.perCm).toBe(0.2);
    expect(axis.min).toBe(0);
    expect(axis.max).toBeCloseTo(3.8, 10);
    expect(axis.cmCount).toBe(19);
    expect(axis.plotMm).toBe(190);
    expect(axis.plotMm).toBeLessThanOrEqual(248);
  });

  it('expands a non-zero range to whole centimetres', () => {
    const axis = planAxis(5, 35, { includeZero: true, capacityMm: 163 });
    expect(axis.perCm).toBe(2.5);
    expect(axis.min).toBe(0);
    expect(axis.max).toBeCloseTo(37.5, 10);
    expect(axis.max).toBeGreaterThanOrEqual(35);
    expect((axis.max - axis.min) % axis.perCm).toBeCloseTo(0, 10);
    expect(axis.plotMm).toBeLessThanOrEqual(163);
  });

  it('handles a constant data set without collapsing the axis', () => {
    const axis = planAxis(2, 2, { includeZero: true, capacityMm: 248 });
    expect(axis.max).toBeGreaterThan(axis.min);
    expect(axis.cmCount).toBeGreaterThan(0);
  });
});

describe('snapToMultiple', () => {
  it('snaps with a small tolerance for floating point noise', () => {
    expect(snapToMultiple(0.3, 0.1, 'floor')).toBeCloseTo(0.3, 12);
    expect(snapToMultiple(0.3, 0.1, 'ceil')).toBeCloseTo(0.3, 12);
    expect(snapToMultiple(0.31, 0.1, 'floor')).toBeCloseTo(0.3, 12);
    expect(snapToMultiple(0.31, 0.1, 'ceil')).toBeCloseTo(0.4, 12);
  });
});

describe('computeGraphPaperPlan', () => {
  it('places the A4 working area on a full A4 sheet', () => {
    const plan = computeGraphPaperPlan({
      points: [
        { x: 0, y: 0 },
        { x: 100, y: 10 },
      ],
      settings: A4,
      hasData: true,
    });
    expect(plan.paperWidthMm).toBe(210);
    expect(plan.paperHeightMm).toBe(297);
    expect(plan.sheetLeftMm).toBe(15);
    expect(plan.sheetTopMm).toBe(13.5);
    expect(plan.gridWidthMm).toBe(plan.x.plotMm);
    expect(plan.gridHeightMm).toBe(plan.y.plotMm);
    expect(plan.gridLeftMm).toBe(15 + 13);
    expect(plan.gridTopMm + plan.gridHeightMm).toBeLessThanOrEqual(13.5 + 270 - 13);
  });

  it('keeps error bars inside the automatic axis limits', () => {
    const plan = computeGraphPaperPlan({
      points: [
        { x: 0, y: 0, xErr: 1, yErr: 0.5 },
        { x: 10, y: 5, xErr: 1, yErr: 0.5 },
      ],
      settings: A4,
      hasData: true,
    });
    expect(plan.x.min).toBeLessThanOrEqual(0 - 1);
    expect(plan.x.max).toBeGreaterThanOrEqual(10 + 1);
    expect(plan.y.min).toBeLessThanOrEqual(0 - 0.5);
    expect(plan.y.max).toBeGreaterThanOrEqual(5 + 0.5);
  });

  it('provides a usable fallback scale without data', () => {
    const plan = computeGraphPaperPlan({
      points: [],
      settings: A4,
      hasData: false,
    });
    expect(plan.x.cmCount).toBeGreaterThan(0);
    expect(plan.y.cmCount).toBe(plan.x.cmCount);
    expect(plan.warnings.join(' ')).toMatch(/add data/i);
  });
});

describe('points in millimetres', () => {
  it('measures each point from the grid corner (worked by hand)', () => {
    // x 1..5 s, y 2.1..10.1 V on A4 portrait (180 × 270 mm usable), axes from 0:
    // x needs 5 s in 180 − 13 − 4 = 163 mm → 1 cm = 0.5 s (0.25 s would need 20 cm);
    // y needs 10.1 V in 270 − 9 − 13 = 248 mm → 1 cm = 0.5 V (0.25 V would need 41 cm).
    // So 1 mm = 0.05 s and 0.05 V: (3 s, 6.2 V) is 60 mm from the left and 124 mm up.
    const points = [
      { x: 1, y: 2.1 },
      { x: 3, y: 6.2 },
      { x: 5, y: 10.1 },
    ];
    const settings = { paper: 'A4' as const, orientation: 'portrait' as const, widthMm: 180, heightMm: 270, includeZeroX: true, includeZeroY: true };
    const plan = computeGraphPaperPlan({ points, settings, hasData: true });
    expect(plan.x.perCm).toBe(0.5);
    expect(plan.y.perCm).toBe(0.5);
    const mm = pointsInMm(plan, points);
    expect(mm.map((p) => [Number(p.fromLeftMm.toFixed(6)), Number(p.fromBottomMm.toFixed(6))])).toEqual([
      [20, 42],
      [60, 124],
      [100, 202],
    ]);
  });
});
