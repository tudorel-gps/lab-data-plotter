import type { Dataset, DataRow, FitModel } from '../types';

export function blankRow(): DataRow {
  return { x: '', y: '', xErr: '', yErr: '' };
}

export function blankRows(count = 3): DataRow[] {
  return Array.from({ length: count }, () => blankRow());
}

export function blankDataset(): Dataset {
  return {
    title: '',
    xName: 'x',
    xUnit: '',
    yName: 'y',
    yUnit: '',
    rows: blankRows(3),
  };
}

export interface Example {
  id: 'ohm' | 'capacitor';
  label: string;
  description: string;
  fitModel: FitModel;
  title: string;
  xName: string;
  xUnit: string;
  yName: string;
  yUnit: string;
  rows: DataRow[];
}

function row(x: string, y: string, xErr = '', yErr = ''): DataRow {
  return { x, y, xErr, yErr };
}

export const EXAMPLES: Example[] = [
  {
    id: 'ohm',
    label: "Ohm's law",
    description: 'U against I for a 100 Ω resistor',
    fitModel: 'linear',
    title: "Ohm's law: voltage vs current",
    xName: 'I',
    xUnit: 'mA',
    yName: 'U',
    yUnit: 'V',
    rows: [
      row('5.0', '0.49', '0.1', '0.02'),
      row('10.0', '0.99', '0.1', '0.02'),
      row('15.0', '1.51', '0.1', '0.03'),
      row('20.0', '2.00', '0.1', '0.02'),
      row('25.0', '2.51', '0.1', '0.03'),
      row('30.0', '3.02', '0.1', '0.02'),
      row('35.0', '3.52', '0.1', '0.03'),
    ],
  },
  {
    id: 'capacitor',
    label: 'Capacitor discharge',
    description: 'Voltage on a 1000 µF capacitor over time',
    fitModel: 'exponential',
    title: 'Capacitor discharge',
    xName: 't',
    xUnit: 's',
    yName: 'U',
    yUnit: 'V',
    rows: [
      row('0.0', '5.00', '', '0.05'),
      row('0.5', '4.37', '', '0.05'),
      row('1.0', '3.81', '', '0.05'),
      row('1.5', '3.30', '', '0.05'),
      row('2.0', '2.90', '', '0.05'),
      row('2.5', '2.51', '', '0.05'),
      row('3.0', '2.19', '', '0.05'),
      row('3.5', '1.90', '', '0.05'),
      row('4.0', '1.66', '', '0.05'),
      row('4.5', '1.44', '', '0.05'),
      row('5.0', '1.26', '', '0.05'),
      row('5.5', '1.09', '', '0.05'),
      row('6.0', '0.95', '', '0.05'),
    ],
  },
];

export function exampleDataset(example: Example): Dataset {
  return {
    title: example.title,
    xName: example.xName,
    xUnit: example.xUnit,
    yName: example.yName,
    yUnit: example.yUnit,
    rows: example.rows.map((r) => ({ ...r })),
  };
}
