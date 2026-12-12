import type { Dataset, FitPoint } from '../types';
import { parseNumericInput } from './format';

export interface CollectedPoints {
  points: FitPoint[];
  totalRows: number;
  completeRows: number;
  incompleteRows: number;
  invalidRows: number;
  discardedErrors: number;
}

export interface DataExtents {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export function collectPoints(dataset: Dataset): CollectedPoints {
  const points: FitPoint[] = [];
  let completeRows = 0;
  let incompleteRows = 0;
  let invalidRows = 0;
  let discardedErrors = 0;

  for (const row of dataset.rows) {
    const xText = row.x.trim();
    const yText = row.y.trim();
    const xErrText = row.xErr.trim();
    const yErrText = row.yErr.trim();
    const hasAnything = Boolean(xText || yText || xErrText || yErrText);
    if (!hasAnything) continue;

    const x = parseNumericInput(xText);
    const y = parseNumericInput(yText);
    if (x === null || y === null) {
      if ((!xText && yText) || (xText && !yText)) incompleteRows += 1;
      else invalidRows += 1;
      continue;
    }

    let xErr: number | undefined;
    let yErr: number | undefined;
    if (xErrText) {
      const parsed = parseNumericInput(xErrText);
      if (parsed !== null && parsed > 0) xErr = parsed;
      else discardedErrors += 1;
    }
    if (yErrText) {
      const parsed = parseNumericInput(yErrText);
      if (parsed !== null && parsed > 0) yErr = parsed;
      else discardedErrors += 1;
    }

    const point: FitPoint = { x, y };
    if (xErr !== undefined) point.xErr = xErr;
    if (yErr !== undefined) point.yErr = yErr;
    points.push(point);
    completeRows += 1;
  }

  return {
    points,
    totalRows: dataset.rows.length,
    completeRows,
    incompleteRows,
    invalidRows,
    discardedErrors,
  };
}

export function extentsWithErrors(points: FitPoint[]): DataExtents | null {
  if (points.length === 0) return null;
  let xMin = Infinity;
  let xMax = -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;
  for (const point of points) {
    xMin = Math.min(xMin, point.x - (point.xErr ?? 0));
    xMax = Math.max(xMax, point.x + (point.xErr ?? 0));
    yMin = Math.min(yMin, point.y - (point.yErr ?? 0));
    yMax = Math.max(yMax, point.y + (point.yErr ?? 0));
  }
  if (![xMin, xMax, yMin, yMax].every(Number.isFinite)) return null;
  return { xMin, xMax, yMin, yMax };
}

export function weightedPointCount(points: FitPoint[]): number {
  return points.filter((point) => typeof point.yErr === 'number' && point.yErr > 0).length;
}
