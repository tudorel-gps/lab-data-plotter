import type { AppState, DataRow, Dataset, FitModel, PaperSize, PaperSettings } from '../types';
import { blankDataset } from './datasets';

export const STORAGE_KEY = 'lab-data-plotter:v1';

export function defaultPaperSettings(): PaperSettings {
  return {
    paper: 'A4',
    orientation: 'portrait',
    widthMm: 180,
    heightMm: 270,
    includeZeroX: true,
    includeZeroY: true,
  };
}

export function defaultState(): AppState {
  return {
    version: 1,
    dataset: blankDataset(),
    fitModel: 'linear',
    paper: defaultPaperSettings(),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function stringOr(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function numberOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function boolOr(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function sanitizeRows(value: unknown): DataRow[] {
  if (!Array.isArray(value)) return blankDataset().rows;
  const rows = value
    .filter(isRecord)
    .map((row) => ({
      x: stringOr(row.x, ''),
      y: stringOr(row.y, ''),
      xErr: stringOr(row.xErr, ''),
      yErr: stringOr(row.yErr, ''),
    }))
    .slice(0, 500);
  return rows.length > 0 ? rows : blankDataset().rows;
}

function sanitizeDataset(value: unknown): Dataset {
  const fallback = blankDataset();
  if (!isRecord(value)) return fallback;
  return {
    title: stringOr(value.title, fallback.title),
    xName: stringOr(value.xName, fallback.xName),
    xUnit: stringOr(value.xUnit, fallback.xUnit),
    yName: stringOr(value.yName, fallback.yName),
    yUnit: stringOr(value.yUnit, fallback.yUnit),
    rows: sanitizeRows(value.rows),
  };
}

function sanitizePaper(value: unknown): PaperSettings {
  const fallback = defaultPaperSettings();
  if (!isRecord(value)) return fallback;
  const paper: PaperSize = value.paper === 'A5' ? 'A5' : 'A4';
  const orientation = value.orientation === 'landscape' ? 'landscape' : 'portrait';
  return {
    paper,
    orientation,
    widthMm: Math.min(500, Math.max(40, numberOr(value.widthMm, fallback.widthMm))),
    heightMm: Math.min(500, Math.max(40, numberOr(value.heightMm, fallback.heightMm))),
    includeZeroX: boolOr(value.includeZeroX, true),
    includeZeroY: boolOr(value.includeZeroY, true),
  };
}

function sanitizeModel(value: unknown): FitModel {
  if (
    value === 'linear' ||
    value === 'proportional' ||
    value === 'exponential' ||
    value === 'power' ||
    value === 'logarithmic'
  ) {
    return value;
  }
  return 'linear';
}

export function loadState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return defaultState();
    return {
      version: 1,
      dataset: sanitizeDataset(parsed.dataset),
      fitModel: sanitizeModel(parsed.fitModel),
      paper: sanitizePaper(parsed.paper),
    };
  } catch {
    return defaultState();
  }
}

export function saveState(state: AppState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearStoredState(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage can be blocked by privacy settings; the app still works.
  }
}

export function paperDefaults(paper: PaperSize, orientation: 'portrait' | 'landscape'): {
  widthMm: number;
  heightMm: number;
} {
  const portrait = paper === 'A4' ? { widthMm: 180, heightMm: 270 } : { widthMm: 120, heightMm: 180 };
  if (orientation === 'portrait') return { ...portrait };
  return { widthMm: portrait.heightMm, heightMm: portrait.widthMm };
}

export function paperPhysicalSize(paper: PaperSize, orientation: 'portrait' | 'landscape'): {
  widthMm: number;
  heightMm: number;
} {
  const base = paper === 'A4' ? { widthMm: 210, heightMm: 297 } : { widthMm: 148, heightMm: 210 };
  if (orientation === 'portrait') return base;
  return { widthMm: base.heightMm, heightMm: base.widthMm };
}
