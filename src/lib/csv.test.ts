import { describe, expect, it } from 'vitest';
import { parsePastedData } from './csv';

describe('parsePastedData', () => {
  it('parses tab-separated spreadsheet data with headers and units', () => {
    const result = parsePastedData('U [V]\tI [mA]\n0.5\t5\n1.0\t10');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.rows).toHaveLength(2);
    expect(result.data.rows[1]).toEqual({ x: '1.0', y: '10', xErr: '', yErr: '' });
    expect(result.data.xName).toBe('U');
    expect(result.data.xUnit).toBe('V');
    expect(result.data.yName).toBe('I');
    expect(result.data.yUnit).toBe('mA');
    expect(result.data.hadHeader).toBe(true);
  });

  it('parses comma-separated data with optional error columns', () => {
    const result = parsePastedData('x,y,dx,dy\n1,2,0.1,0.2\n2,4,0.1,0.2');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.rows).toEqual([
      { x: '1', y: '2', xErr: '0.1', yErr: '0.2' },
      { x: '2', y: '4', xErr: '0.1', yErr: '0.2' },
    ]);
  });

  it('uses semicolons with decimal commas', () => {
    const result = parsePastedData('1,5;2,5\n3,5;4,5\n5,5;6,5');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.rows[0]).toEqual({ x: '1,5', y: '2,5', xErr: '', yErr: '' });
    expect(result.data.hadHeader).toBe(false);
  });

  it('parses whitespace-separated numbers', () => {
    const result = parsePastedData('1 2\n3 4');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.rows).toHaveLength(2);
  });

  it('ignores blank lines and comment lines', () => {
    const result = parsePastedData('# measured in lab\n\n1,2\n3,4\n');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.rows).toHaveLength(2);
  });

  it('reports a useful error for a malformed row', () => {
    const result = parsePastedData('x,y\n1,2\n3,not-a-number');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/line 3/i);
      expect(result.error).toMatch(/numbers/i);
    }
  });

  it('rejects more than four columns', () => {
    const result = parsePastedData('a,b,c,d,e\n1,2,3,4,5');
    expect(result.ok).toBe(false);
  });

  it('rejects empty input', () => {
    expect(parsePastedData('   \n').ok).toBe(false);
  });
});
