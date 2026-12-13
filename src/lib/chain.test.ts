import { describe, expect, it } from 'vitest';
import { defaultChoice, parseCsvTable, selectColumns, type CsvTable } from './csvTable';
import { performFit } from './math';

// End-to-end hand-off, December 2026. The fixtures are byte-for-byte copies
// of files written by the other tools, each pinned by a test there:
// - plot-*.csv: tefitzco-plot tests/fixtures (its tests/chain.test.ts), from
//   LTspice files in tefitzco-plot/samples;
// - filters-sk_butter.csv: tefitzco-filters tests/fixtures (its
//   tests/chain.test.ts), Filter Studio's export of the same Sallen-Key
//   filter that plot-filters_sk_butter_ac.csv simulates.
const fixtures = import.meta.glob('./fixtures/*.csv', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const table = (name: string): CsvTable => {
  const text = fixtures[`./fixtures/${name}`];
  if (text === undefined) throw new Error(`no fixture ${name}`);
  const r = parseCsvTable(text);
  if (!r.ok) throw new Error(r.error);
  return r.table;
};

const column = (t: CsvTable, name: string): number[] => {
  const c = t.columns.find((col) => col.name === name);
  if (!c) throw new Error(`no column ${name}`);
  return c.values as number[];
};

describe('.raw → plot → CSV → lab', () => {
  it('divider: the default columns and a linear fit give 2.2/6.9', () => {
    const t = table('plot-divider47_dc.csv');
    const choice = defaultChoice(t);
    expect([t.columns[choice.x]!.name, t.columns[choice.x]!.unit]).toEqual(['V1', 'V']);
    expect(t.columns[choice.y]!.name).toBe('V(out)');
    const r = selectColumns(t, choice);
    if (!r.ok) throw new Error(r.error);
    expect(r.data.count).toBe(101);
    const fit = performFit('linear', r.data.rows.map((row) => ({ x: Number(row.x), y: Number(row.y) })));
    if (!fit.ok) throw new Error(fit.error);
    // divider47_dc.cir: R1 = 4.7 kΩ, R2 = 2.2 kΩ → 2.2/6.9 = 0.3188406.
    expect(fit.coefficients.a).toBeCloseTo(2.2 / 6.9, 6);
    expect(Math.abs(fit.coefficients.b!)).toBeLessThan(1e-6);
  });

  it('AC export: x is the frequency named in # range, dB and phase are columns', () => {
    const t = table('plot-filters_sk_butter_ac.csv');
    expect(t.columns.map((c) => [c.name, c.unit])).toEqual([
      ['frequency', 'Hz'],
      ['V(out) dB', ''],
      ['V(out) phase', 'deg'],
    ]);
    expect(defaultChoice(t).x).toBe(0);
  });
});

describe('filters → CSV → lab', () => {
  it('reads the Filter Studio export with frequency as x', () => {
    const t = table('filters-sk_butter.csv');
    expect(t.comments[0]).toBe('Tefitzco Filter Studio export');
    expect(t.columns.map((c) => [c.name, c.unit])).toEqual([
      ['frequency', 'Hz'],
      ['gain dB', ''],
      ['phase', 'deg'],
    ]);
    const choice = defaultChoice(t);
    expect(choice.x).toBe(0);
    const r = selectColumns(t, { ...choice, y: 1 });
    expect(r.ok && r.data.count).toBe(300);
  });

  it("Filter Studio's prediction matches the LTspice simulation of the same filter", () => {
    // Interpolate the tool's response (log f) at LTspice's frequencies.
    const tool = table('filters-sk_butter.csv');
    const sim = table('plot-filters_sk_butter_ac.csv');
    const tf = column(tool, 'frequency').map(Math.log10);
    const tdb = column(tool, 'gain dB');
    const sf = column(sim, 'frequency');
    const sdb = column(sim, 'V(out) dB');
    let worst = 0;
    sf.forEach((f, i) => {
      const x = Math.log10(f);
      const j = tf.findIndex((v) => v >= x);
      if (j <= 0) return;
      const k = (x - tf[j - 1]!) / (tf[j]! - tf[j - 1]!);
      const predicted = tdb[j - 1]! + k * (tdb[j]! - tdb[j - 1]!);
      worst = Math.max(worst, Math.abs(predicted - sdb[i]!));
    });
    // Linear interpolation between 300 log-spaced points: well under 0.05 dB.
    expect(worst).toBeLessThan(0.05);
  });
});
