import { describe, expect, it } from 'vitest';
import { niceScale, renderChart } from './chart';

const base = {
  title: '',
  xName: 'x',
  xUnit: '',
  yName: 'y',
  yUnit: '',
  points: [],
  fit: null,
  width: 640,
  height: 400,
};

describe('niceScale', () => {
  it('builds round ticks that include the data', () => {
    const scale = niceScale(0.4, 9.3, 6);
    expect(scale.min).toBe(0);
    expect(scale.max).toBeGreaterThanOrEqual(9.3);
    expect(scale.step).toBe(2);
    expect(scale.ticks).toEqual([0, 2, 4, 6, 8, 10]);
  });

  it('handles a constant data set without dividing by zero', () => {
    const scale = niceScale(5, 5, 5);
    expect(scale.max).toBeGreaterThan(scale.min);
    expect(scale.ticks.length).toBeGreaterThan(1);
  });

  it('swaps reversed limits', () => {
    const scale = niceScale(10, 0, 5);
    expect(scale.min).toBeLessThan(scale.max);
  });
});

describe('renderChart', () => {
  it('renders an accessible empty state', () => {
    const result = renderChart({ ...base, width: 320, height: 300 });
    expect(result.hasData).toBe(false);
    expect(result.svg).toContain('role="img"');
    expect(result.svg).toContain('Add data to see your graph');
  });

  it('draws error bars for points that have them', () => {
    const result = renderChart({
      ...base,
      points: [{ x: 1, y: 2, xErr: 0.2, yErr: 0.3 }],
    });
    const errorBarLines = result.svg.match(/stroke="#55a79d"/g) ?? [];
    expect(errorBarLines).toHaveLength(6);
    expect(result.svg).toContain('<circle');
  });

  it('shortens a long title so it cannot run off a narrow chart', () => {
    const title = 'A very long experiment title that would otherwise overflow the chart area';
    const result = renderChart({ ...base, width: 320, height: 300, title });
    const rendered = result.svg.match(/<title>([^<]*)<\/title>/)?.[1] ?? '';
    expect(rendered.endsWith('…')).toBe(true);
    expect(rendered.length).toBeLessThan(title.length);
    expect(rendered.length).toBeLessThan(45);
  });

  it('uses the full title when it fits', () => {
    const result = renderChart({ ...base, width: 900, height: 500, title: 'Short title' });
    expect(result.svg).toContain('<title>Short title</title>');
  });
});
