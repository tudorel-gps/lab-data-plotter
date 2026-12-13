import type { DataRow } from '../types';
import { parseNumericInput } from './format';

export interface ParsedPaste {
  rows: DataRow[];
  xName?: string;
  xUnit?: string;
  yName?: string;
  yUnit?: string;
  count: number;
  hadHeader: boolean;
}

export type PasteResult = { ok: true; data: ParsedPaste } | { ok: false; error: string };

export type Delimiter = '\t' | ',' | ';' | ' ';

function countDelimiter(line: string, delimiter: string): number {
  let count = 0;
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && char === delimiter) {
      count += 1;
    }
  }
  return count;
}

export function detectDelimiter(lines: string[]): Delimiter {
  const sample = lines.slice(0, 12);
  const counts = {
    '\t': 0,
    ',': 0,
    ';': 0,
  };
  for (const line of sample) {
    counts['\t'] += countDelimiter(line, '\t');
    counts[','] += countDelimiter(line, ',');
    counts[';'] += countDelimiter(line, ';');
  }
  if (counts['\t'] > 0 && counts['\t'] >= counts[';'] && counts['\t'] >= counts[',']) return '\t';
  // Prefer semicolons when present: European spreadsheets use ";" between
  // columns and "," as the decimal separator.
  if (counts[';'] > 0) return ';';
  if (counts[','] > 0) return ',';
  return ' ';
}

export function splitLine(line: string, delimiter: Delimiter): string[] {
  if (delimiter === ' ') return line.trim().split(/\s+/);
  const cells: string[] = [];
  let current = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index]!;
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && char === delimiter) {
      cells.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function numericCell(text: string, delimiter: Delimiter): number | null {
  let value = text.trim().replace(/\u2212/g, '-');
  if (!value) return null;
  if (delimiter !== ',' && value.includes(',') && !value.includes('.')) {
    value = value.replace(',', '.');
  }
  return parseNumericInput(value);
}

export function looksNumeric(text: string, delimiter: Delimiter): boolean {
  return text.trim() === '' || numericCell(text, delimiter) !== null;
}

export function parseLabel(text: string): { name: string; unit: string } {
  const trimmed = text.trim();
  if (!trimmed) return { name: '', unit: '' };
  const bracketed = trimmed.match(/^(.*?)\s*\[([^\]]*)\]\s*$/);
  if (bracketed) {
    return { name: (bracketed[1] ?? '').trim(), unit: (bracketed[2] ?? '').trim() };
  }
  const parenthesised = trimmed.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
  if (parenthesised) {
    return { name: (parenthesised[1] ?? '').trim(), unit: (parenthesised[2] ?? '').trim() };
  }
  return { name: trimmed, unit: '' };
}

export function parsePastedData(raw: string): PasteResult {
  const allLines = raw
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'));
  if (allLines.length === 0) return { ok: false, error: 'The paste box is empty.' };

  const delimiter = detectDelimiter(allLines);
  const firstCells = splitLine(allLines[0]!, delimiter);
  const firstIsHeader = firstCells.some((cell) => !looksNumeric(cell, delimiter));
  let labels: { name: string; unit: string } | undefined;
  let yLabels: { name: string; unit: string } | undefined;

  if (firstIsHeader) {
    const cleaned = [...firstCells];
    while (cleaned.length > 0 && cleaned[cleaned.length - 1] === '') cleaned.pop();
    if (cleaned.length < 2) {
      return {
        ok: false,
        error: 'The header needs at least an x and a y column. Separate columns with tabs, commas or semicolons.',
      };
    }
    if (cleaned.length > 4) {
      return { ok: false, error: 'Use at most four columns: x, y, x-error, y-error.' };
    }
    labels = parseLabel(cleaned[0] ?? '');
    yLabels = parseLabel(cleaned[1] ?? '');
  }

  const dataLines = firstIsHeader ? allLines.slice(1) : allLines;
  if (dataLines.length === 0) return { ok: false, error: 'No data rows were found below the header.' };

  const rows: DataRow[] = [];
  for (let index = 0; index < dataLines.length; index += 1) {
    const line = dataLines[index]!;
    const cells = splitLine(line, delimiter);
    while (cells.length > 0 && cells[cells.length - 1] === '') cells.pop();
    if (cells.length < 2) {
      return {
        ok: false,
        error: `Line ${index + 1 + (firstIsHeader ? 1 : 0)} needs at least x and y values.`,
      };
    }
    if (cells.length > 4) {
      return {
        ok: false,
        error: `Line ${index + 1 + (firstIsHeader ? 1 : 0)} has more than four columns.`,
      };
    }
    const numbers = cells.map((cell) => numericCell(cell, delimiter));
    if (numbers[0] === null || numbers[1] === null) {
      return {
        ok: false,
        error: `Line ${index + 1 + (firstIsHeader ? 1 : 0)}: x and y must both be numbers.`,
      };
    }
    if ([0, 1, 2, 3].some((column) => column < cells.length && cells[column] !== '' && numbers[column] === null)) {
      return {
        ok: false,
        error: `Line ${index + 1 + (firstIsHeader ? 1 : 0)} contains a value that is not a number.`,
      };
    }
    rows.push({
      x: cells[0] ?? '',
      y: cells[1] ?? '',
      xErr: cells[2] ?? '',
      yErr: cells[3] ?? '',
    });
  }

  if (rows.length === 0) return { ok: false, error: 'No data rows were found.' };

  return {
    ok: true,
    data: {
      rows,
      count: rows.length,
      hadHeader: firstIsHeader,
      ...(labels?.name ? { xName: labels.name } : {}),
      ...(labels?.unit ? { xUnit: labels.unit } : {}),
      ...(yLabels?.name ? { yName: yLabels.name } : {}),
      ...(yLabels?.unit ? { yUnit: yLabels.unit } : {}),
    },
  };
}
