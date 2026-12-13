import { describe, expect, it } from 'vitest';
import { defaultChoice, fewValues, parseCsvTable, selectColumns, type CsvTable } from './csvTable';
import { performFit } from './math';

// The fixtures are real files written by Tefitzco Plot ("CSV of the data in
// view") from its LTspice samples: the shared Tefitzco CSV format.
const fixtures = import.meta.glob('./fixtures/*.csv', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const fixture = (name: string): string => {
  const text = fixtures[`./fixtures/${name}`];
  if (text === undefined) throw new Error(`no fixture ${name}`);
  return text;
};
const table = (text: string): CsvTable => {
  const r = parseCsvTable(text);
  if (!r.ok) throw new Error(r.error);
  return r.table;
};

describe('CSV files (shared Tefitzco format)', () => {
  it('reads a Plot transient export: comments, name [unit] headers', () => {
    const t = table(fixture('plot-rc_tran.csv'));
    expect(t.comments[0]).toBe('Tefitzco Plot export (plot.tefitzco.com)');
    expect(t.columns.map((c) => [c.name, c.unit])).toEqual([
      ['time', 's'],
      ['V(out)', 'V'],
    ]);
    expect(t.rows).toBe(1000);
    const choice = defaultChoice(t);
    expect(choice).toEqual({ x: 0, y: 1, xErr: -1, yErr: -1 });
    const r = selectColumns(t, choice);
    expect(r.ok && r.data.count).toBe(1000);
    // RC charge, 5 V, τ = R·C = 1 kΩ · 1 µF = 1 ms (rc_tran.cir): every point on
    // 5·(1 − e^(−t/τ)) within LTspice's tolerance.
    for (let i = 0; i < t.rows; i += 1) {
      const tt = t.columns[0]!.values[i]!;
      expect(Math.abs(t.columns[1]!.values[i]! - 5 * (1 - Math.exp(-tt / 1e-3)))).toBeLessThan(2e-3);
    }
  });

  it('reads a .step export: the parameter column picks one run', () => {
    const t = table(fixture('plot-rc_step.csv'));
    expect(t.columns.map((c) => c.header)).toEqual(['r []', 'time [s]', 'V(out) [V]']);
    expect(fewValues(t.columns[0]!)).toEqual([1000, 2000, 5000]) // rc_step.cir: .step param R list 1k 2k 5k;
    const choice = defaultChoice(t);
    expect(choice).toEqual({ x: 1, y: 2, xErr: -1, yErr: -1, where: { column: 0, value: 1000 } });
    const r = selectColumns(t, choice);
    const n = t.columns[0]!.values.filter((v) => v === 1000).length;
    expect(r.ok && r.data.count).toBe(n);
    expect(r.ok && [r.data.xName, r.data.xUnit, r.data.yName, r.data.yUnit]).toEqual(['time', 's', 'V(out)', 'V']);
  });

  it('X-Y export: x is the signal named in the range comment; a linear fit gives the divider ratio', () => {
    const t = table(fixture('plot-divider_dc.csv'));
    const choice = defaultChoice(t);
    expect(t.columns[choice.x]!.name).toBe('V(in)');
    expect(t.columns[choice.y]!.name).toBe('V(out)');
    const r = selectColumns(t, choice);
    if (!r.ok) throw new Error(r.error);
    const fit = performFit('linear', r.data.rows.map((row) => ({ x: Number(row.x), y: Number(row.y) })));
    if (!fit.ok) throw new Error(fit.error);
    // divider_dc.cir: R1 = 1 kΩ, R2 = 2 kΩ, so V(out)/V(in) = 2k/(1k+2k) = 2/3.
    // Below 0.5 V the diode on the output draws about 1e-5 of R2's current.
    expect(fit.coefficients.a).toBeCloseTo(2 / 3, 4);
    expect(Math.abs(fit.coefficients.b!)).toBeLessThan(1e-5);
  });

  it('accepts semicolons with decimal commas, tabs, and files without a header', () => {
    expect(table('U [V];I [mA]\n0,5;1,2\n1,0;2,4').columns[1]!.values).toEqual([1.2, 2.4]);
    const t = table('1\t2\n3\t4');
    expect(t.hadHeader).toBe(false);
    expect(t.columns.map((c) => c.name)).toEqual(['x', 'y']);
  });

  it('explains problems with the line number', () => {
    const fail = (text: string) => {
      const r = parseCsvTable(text);
      return r.ok ? '' : r.error;
    };
    expect(fail('# only a comment')).toBe('The file has no data.');
    expect(fail('a [V],b [V]')).toBe('The file has a header row but no data under it.');
    expect(fail('# c\na,b\n1,2\n3')).toBe('Line 4 has 1 values, but the header has 2.');
    expect(fail('a,b\n1,x')).toBe('Line 2, column “b”: “x” is not a number.');
    const t = table('a,b\n1,2');
    const same = selectColumns(t, { x: 0, y: 0, xErr: -1, yErr: -1 });
    expect(same.ok ? '' : same.error).toBe('x and y must be different columns.');
  });

  it('refuses more than 1000 points, with a way out', () => {
    const big = table(`t [s],v [V]\n${Array.from({ length: 1001 }, (_, i) => `${i},${i}`).join('\n')}`);
    const r = selectColumns(big, defaultChoice(big));
    expect(r.ok ? '' : r.error).toContain('1001 points; Lab takes up to 1000');
  });
});
