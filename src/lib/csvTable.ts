// Opening a CSV file with any number of columns, then choosing which columns
// become x, y and the error bars. The file format is the shared Tefitzco CSV
// format (tefitzco-calc docs/CSV-FORMAT.md): `#` comment lines, one header
// row `name [unit]`, comma and decimal point. Like the paste box, it also
// accepts semicolons, tabs or spaces, a decimal comma, `name (unit)` headers
// and files without a header.

import type { DataRow } from '../types';
import type { ParsedPaste } from './csv';
import { detectDelimiter, looksNumeric, numericCell, parseLabel, splitLine } from './csv';

/** Lab plots and fits at most this many points from a file. */
export const MAX_IMPORT_ROWS = 1000;
/** A file may hold more rows (a whole simulation); a filter or column choice then picks the points. */
export const MAX_FILE_ROWS = 200000;

export interface CsvColumn {
  /** The header as written, e.g. "V(out) [V]". */
  header: string;
  name: string;
  unit: string;
  values: number[];
}

export interface CsvTable {
  columns: CsvColumn[];
  rows: number;
  comments: string[];
  hadHeader: boolean;
}

export type TableResult = { ok: true; table: CsvTable } | { ok: false; error: string };

export function parseCsvTable(text: string): TableResult {
  const comments: string[] = [];
  const lines: { text: string; no: number }[] = [];
  text
    .replace(/^﻿/, '')
    .split(/\r\n|\n|\r/)
    .forEach((line, index) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      if (trimmed.startsWith('#')) comments.push(trimmed.replace(/^#\s?/, ''));
      else lines.push({ text: trimmed, no: index + 1 });
    });
  if (lines.length === 0) return { ok: false, error: 'The file has no data.' };

  const delimiter = detectDelimiter(lines.map((l) => l.text));
  const first = splitLine(lines[0]!.text, delimiter);
  const hadHeader = first.some((cell) => !looksNumeric(cell, delimiter) || cell === '');
  const width = first.length;
  if (width < 2) return { ok: false, error: 'The file needs at least two columns, separated by commas, semicolons or tabs.' };

  const columns: CsvColumn[] = first.map((cell, k) => {
    if (!hadHeader) return { header: '', name: k === 0 ? 'x' : k === 1 ? 'y' : `column ${k + 1}`, unit: '', values: [] };
    const { name, unit } = parseLabel(cell);
    return { header: cell, name: name || `column ${k + 1}`, unit, values: [] };
  });

  const body = hadHeader ? lines.slice(1) : lines;
  if (body.length === 0) return { ok: false, error: 'The file has a header row but no data under it.' };
  if (body.length > MAX_FILE_ROWS) {
    return { ok: false, error: `The file has ${body.length} rows; Lab opens files of up to ${MAX_FILE_ROWS} rows.` };
  }
  for (const { text: line, no } of body) {
    const cells = splitLine(line, delimiter);
    if (cells.length !== width) {
      return { ok: false, error: `Line ${no} has ${cells.length} values, but the header has ${width}.` };
    }
    for (let k = 0; k < width; k += 1) {
      const value = numericCell(cells[k]!, delimiter);
      if (value === null) {
        return { ok: false, error: `Line ${no}, column “${columns[k]!.name}”: “${cells[k]}” is not a number.` };
      }
      columns[k]!.values.push(value);
    }
  }
  return { ok: true, table: { columns, rows: body.length, comments, hadHeader } };
}

/** The distinct values of a column, if it has between 2 and `max` of them (a .step parameter, a run number). */
export function fewValues(column: CsvColumn, max = 20): number[] | null {
  const seen: number[] = [];
  for (const v of column.values) {
    if (!seen.includes(v)) {
      seen.push(v);
      if (seen.length > max) return null;
    }
  }
  return seen.length >= 2 ? seen : null;
}

export interface ColumnChoice {
  x: number;
  y: number;
  /** -1 for none. */
  xErr: number;
  yErr: number;
  /** Keep only the rows where column `column` equals `value` (one run of a .step simulation). */
  where?: { column: number; value: number };
}

/**
 * A sensible first choice: x is the variable named in a Tefitzco Plot
 * `# range:` comment, else the first column that is not a run selector;
 * y is the next column; a run selector before x picks its first run.
 */
export function defaultChoice(table: CsvTable): ColumnChoice {
  const { columns } = table;
  const range = table.comments.map((c) => /^range:\s*(.+?)\s+\S+\s+to\s+/.exec(c)).find(Boolean);
  let x = range ? columns.findIndex((c) => c.name === range[1]) : -1;
  if (x < 0) x = columns.findIndex((c, k) => k === columns.length - 1 || !(c.unit === '' && fewValues(c)));
  if (x < 0) x = 0;
  const y = x + 1 < columns.length ? x + 1 : x === 0 ? 1 : 0;
  const selector = columns.findIndex((c, k) => k < x && fewValues(c));
  const choice: ColumnChoice = { x, y, xErr: -1, yErr: -1 };
  if (selector >= 0) choice.where = { column: selector, value: fewValues(columns[selector]!)![0]! };
  return choice;
}

export type SelectResult = { ok: true; data: ParsedPaste } | { ok: false; error: string };

/** The chosen columns as Lab's data rows, with names and units from the header. */
export function selectColumns(table: CsvTable, choice: ColumnChoice): SelectResult {
  const { columns } = table;
  const valid = (k: number, optional: boolean) => (optional && k === -1) || (k >= 0 && k < columns.length);
  if (!valid(choice.x, false) || !valid(choice.y, false) || !valid(choice.xErr, true) || !valid(choice.yErr, true)) {
    return { ok: false, error: 'Choose a column for x and for y.' };
  }
  if (choice.x === choice.y) return { ok: false, error: 'x and y must be different columns.' };
  const rows: DataRow[] = [];
  for (let i = 0; i < table.rows; i += 1) {
    if (choice.where && columns[choice.where.column]!.values[i] !== choice.where.value) continue;
    const cell = (k: number) => (k === -1 ? '' : String(columns[k]!.values[i]));
    rows.push({ x: cell(choice.x), y: cell(choice.y), xErr: cell(choice.xErr), yErr: cell(choice.yErr) });
  }
  if (rows.length === 0) return { ok: false, error: 'No rows are left with this choice.' };
  if (rows.length > MAX_IMPORT_ROWS) {
    return {
      ok: false,
      error: `This choice gives ${rows.length} points; Lab takes up to ${MAX_IMPORT_ROWS}. Pick one run, or export a shorter range from Tefitzco Plot.`,
    };
  }
  const xc = columns[choice.x]!;
  const yc = columns[choice.y]!;
  return {
    ok: true,
    data: {
      rows,
      count: rows.length,
      hadHeader: table.hadHeader,
      ...(table.hadHeader ? { xName: xc.name, xUnit: xc.unit, yName: yc.name, yUnit: yc.unit } : {}),
    },
  };
}
