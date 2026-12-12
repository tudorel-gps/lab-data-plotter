export type FitModel =
  | 'linear'
  | 'proportional'
  | 'exponential'
  | 'power'
  | 'logarithmic';

export type Orientation = 'portrait' | 'landscape';
export type PaperSize = 'A4' | 'A5';

export interface DataRow {
  x: string;
  y: string;
  xErr: string;
  yErr: string;
}

export interface Dataset {
  title: string;
  xName: string;
  xUnit: string;
  yName: string;
  yUnit: string;
  rows: DataRow[];
}

export interface PaperSettings {
  paper: PaperSize;
  orientation: Orientation;
  widthMm: number;
  heightMm: number;
  includeZeroX: boolean;
  includeZeroY: boolean;
}

export interface AppState {
  version: 1;
  dataset: Dataset;
  fitModel: FitModel;
  paper: PaperSettings;
}

export interface FitPoint {
  x: number;
  y: number;
  xErr?: number;
  yErr?: number;
}

export const FIT_MODELS: ReadonlyArray<{ id: FitModel; label: string; tex: string }> = [
  { id: 'linear', label: 'Linear', tex: 'y = ax + b' },
  { id: 'proportional', label: 'Proportional', tex: 'y = ax' },
  { id: 'exponential', label: 'Exponential', tex: 'y = Ae^{bx}' },
  { id: 'power', label: 'Power law', tex: 'y = Ax^{b}' },
  { id: 'logarithmic', label: 'Logarithmic', tex: 'y = a\\ln x + b' },
];
