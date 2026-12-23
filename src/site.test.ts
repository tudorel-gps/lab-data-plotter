import { describe, expect, it } from 'vitest';
import html from '../index.html?raw';
import readme from '../README.md?raw';

describe('the Tefitzco family on the page', () => {
  it('has the standard footer', () => {
    expect(html).toContain('Made by Tefitzco');
    expect(html).toContain('mailto:contact@tefitzco.com');
    expect(html).toContain('/LICENSE.txt');
    expect(html).toContain('/THIRD_PARTY_LICENSES.txt');
    expect(/id="github-link" href="([^"]+)"/.exec(html)?.[1]).toBe('https://github.com/tudorel-gps/lab-data-plotter');
  });
  it('states its role, what it does not do, and links the chain', () => {
    expect(html).toContain('does one thing');
    expect(html).toContain('What it does not do');
    expect(/id="filters-link" href="([^"]+)"/.exec(html)?.[1]).toBe('https://filters.tefitzco.com');
    expect(/id="plot-link" href="([^"]+)"/.exec(html)?.[1]).toBe('https://plot.tefitzco.com');
    expect(/id="calc-link" href="([^"]+)"/.exec(html)?.[1]).toBe('https://calc.tefitzco.com');
    expect(readme).toContain('## Role in the ecosystem');
  });
});
