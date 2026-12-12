import type { FitPoint } from '../types';
import type { SuccessfulFit } from './math';
import { formatTickValue, joinLabel } from './format';

export interface ChartOptions {
  title: string;
  xName: string;
  xUnit: string;
  yName: string;
  yUnit: string;
  points: FitPoint[];
  fit: SuccessfulFit | null;
  width: number;
  height: number;
}

export interface ChartResult {
  svg: string;
  hasData: boolean;
  plotWidth: number;
  plotHeight: number;
}

export interface NiceScale {
  min: number;
  max: number;
  step: number;
  ticks: number[];
}

export const CHART_COLORS = {
  ink: '#15343d',
  muted: '#5d7076',
  grid: '#dce6e2',
  axis: '#9fb3ad',
  data: '#0f766e',
  dataSoft: '#55a79d',
  fit: '#d95d39',
  paper: '#ffffff',
} as const;

const FIT_LABELS: Record<string, string> = {
  linear: 'Linear fit',
  proportional: 'Proportional fit',
  exponential: 'Exponential fit',
  power: 'Power-law fit',
  logarithmic: 'Logarithmic fit',
};

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function niceStep(raw: number): number {
  if (!(raw > 0) || !Number.isFinite(raw)) return 1;
  const exponent = Math.floor(Math.log10(raw));
  const magnitude = 10 ** exponent;
  const fraction = raw / magnitude;
  let nice = 10;
  if (fraction <= 1) nice = 1;
  else if (fraction <= 2) nice = 2;
  else if (fraction <= 5) nice = 5;
  return nice * magnitude;
}

export function niceScale(minValue: number, maxValue: number, targetTicks = 6): NiceScale {
  let min = Number.isFinite(minValue) ? minValue : 0;
  let max = Number.isFinite(maxValue) ? maxValue : 1;
  if (min > max) [min, max] = [max, min];
  if (min === max) {
    const spread = Math.abs(min) > 0 ? Math.abs(min) * 0.1 : 1;
    min -= spread;
    max += spread;
  }
  const step = niceStep((max - min) / Math.max(2, targetTicks));
  let niceMin = Math.floor(min / step + 1e-10) * step;
  let niceMax = Math.ceil(max / step - 1e-10) * step;
  if (niceMin === niceMax) niceMax = niceMin + step;

  const ticks: number[] = [];
  const count = Math.round((niceMax - niceMin) / step);
  const safeCount = Math.min(200, Math.max(1, count));
  for (let index = 0; index <= safeCount; index += 1) {
    const value = niceMin + index * step;
    const rounded = Number(value.toPrecision(12));
    ticks.push(Object.is(rounded, -0) ? 0 : rounded);
  }
  return {
    min: Number(niceMin.toPrecision(12)),
    max: Number(niceMax.toPrecision(12)),
    step,
    ticks,
  };
}

function paddedExtents(points: FitPoint[]): { xMin: number; xMax: number; yMin: number; yMax: number } {
  if (points.length === 0) return { xMin: 0, xMax: 10, yMin: 0, yMax: 10 };
  let xMin = Infinity;
  let xMax = -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;
  for (const point of points) {
    xMin = Math.min(xMin, point.x - (point.xErr ?? 0));
    xMax = Math.max(xMax, point.x + (point.xErr ?? 0));
    yMin = Math.min(yMin, point.y - (point.yErr ?? 0));
    yMax = Math.max(yMax, point.y + (point.yErr ?? 0));
  }
  if (!Number.isFinite(xMin)) return { xMin: 0, xMax: 10, yMin: 0, yMax: 10 };
  let xRange = xMax - xMin;
  let yRange = yMax - yMin;
  if (!(xRange > 0)) {
    const spread = Math.abs(xMin) > 0 ? Math.abs(xMin) * 0.15 : 1;
    xMin -= spread;
    xMax += spread;
    xRange = xMax - xMin;
  }
  if (!(yRange > 0)) {
    const spread = Math.abs(yMin) > 0 ? Math.abs(yMin) * 0.15 : 1;
    yMin -= spread;
    yMax += spread;
    yRange = yMax - yMin;
  }
  const padX = xRange * 0.06;
  const padY = yRange * 0.08;
  return { xMin: xMin - padX, xMax: xMax + padX, yMin: yMin - padY, yMax: yMax + padY };
}

function fitPath(
  fit: SuccessfulFit,
  xScale: NiceScale,
  yScale: NiceScale,
  plot: { left: number; top: number; width: number; height: number },
): string {
  const samples = 280;
  let line = '';
  let penDown = false;
  const toX = (x: number) => plot.left + ((x - xScale.min) / (xScale.max - xScale.min)) * plot.width;
  const toY = (y: number) => plot.top + plot.height - ((y - yScale.min) / (yScale.max - yScale.min)) * plot.height;
  for (let index = 0; index <= samples; index += 1) {
    const x = xScale.min + (index / samples) * (xScale.max - xScale.min);
    if ((fit.model === 'logarithmic' || fit.model === 'power') && x <= 0) {
      penDown = false;
      continue;
    }
    const y = fit.predict(x);
    if (!Number.isFinite(y)) {
      penDown = false;
      continue;
    }
    const sx = toX(x);
    const sy = toY(y);
    // Don't draw a giant asymptote excursion far above or below the plot.
    if (Math.abs(sy - (plot.top + plot.height / 2)) > plot.height * 12) {
      penDown = false;
      continue;
    }
    line += `${penDown ? 'L' : 'M'}${sx.toFixed(2)},${sy.toFixed(2)}`;
    penDown = true;
  }
  return line;
}

function fitLabel(model: string): string {
  return FIT_LABELS[model] ?? 'Fit';
}

export function renderChart(options: ChartOptions): ChartResult {
  const width = Math.max(300, Math.round(options.width));
  const height = Math.max(280, Math.round(options.height));
  const points = options.points.filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
  const hasData = points.length > 0;
  const extents = paddedExtents(hasData ? points : []);
  const targets = width < 480 ? { x: 4, y: 4 } : { x: 6, y: 5 };
  const xScale = niceScale(extents.xMin, extents.xMax, targets.x);
  const yScale = niceScale(extents.yMin, extents.yMax, targets.y);

  const fontSize = width < 480 ? 11 : 12.5;
  const titleSize = width < 480 ? 16 : 18;
  const yTickLabels = yScale.ticks.map((tick) => formatTickValue(tick, yScale.step));
  const yLabelWidth = Math.max(...yTickLabels.map((label) => label.length), 2) * fontSize * 0.57;
  const margin = {
    left: Math.min(width * 0.25, Math.max(width < 480 ? 52 : 58, yLabelWidth + 22)),
    right: 22,
    top: 64,
    bottom: width < 480 ? 54 : 60,
  };
  const plot = {
    left: margin.left,
    top: margin.top,
    width: width - margin.left - margin.right,
    height: height - margin.top - margin.bottom,
  };
  const toX = (x: number) => plot.left + ((x - xScale.min) / (xScale.max - xScale.min)) * plot.width;
  const toY = (y: number) => plot.top + plot.height - ((y - yScale.min) / (yScale.max - yScale.min)) * plot.height;

  const xLabel = joinLabel(options.xName, options.xUnit) || 'x';
  const yLabel = joinLabel(options.yName, options.yUnit) || 'y';
  const rawTitle = options.title.trim() || `${yLabel} vs ${xLabel}`;
  const maxTitleChars = Math.max(18, Math.floor((width - 32) / (titleSize * 0.58)));
  const title =
    rawTitle.length > maxTitleChars
      ? `${rawTitle.slice(0, maxTitleChars - 1).trimEnd()}…`
      : rawTitle;
  const dataLabel = 'Data';
  const fitName = options.fit ? fitLabel(options.fit.model) : '';

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(`${title}. ${xLabel} versus ${yLabel}.`)}">`,
  );
  parts.push(`<title>${escapeXml(title)}</title>`);
  parts.push(`<desc>${escapeXml(`Scatter plot of ${yLabel} against ${xLabel}${options.fit ? ` with a ${fitName.toLowerCase()}` : ''}.`)}</desc>`);
  parts.push(`<rect width="${width}" height="${height}" fill="${CHART_COLORS.paper}"/>`);
  const font = `font-family="ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"`;

  // Grid and y axis ticks
  parts.push(`<g ${font}>`);
  yScale.ticks.forEach((tick, index) => {
    const y = toY(tick);
    if (y < plot.top - 0.1 || y > plot.top + plot.height + 0.1) return;
    parts.push(
      `<line x1="${plot.left}" y1="${y.toFixed(2)}" x2="${plot.left + plot.width}" y2="${y.toFixed(2)}" stroke="${CHART_COLORS.grid}" stroke-width="1"/>`,
    );
    parts.push(
      `<text x="${plot.left - 9}" y="${(y + fontSize * 0.35).toFixed(2)}" text-anchor="end" font-size="${fontSize}" fill="${CHART_COLORS.muted}">${escapeXml(yTickLabels[index] ?? '')}</text>`,
    );
  });

  // x axis ticks
  xScale.ticks.forEach((tick) => {
    const x = toX(tick);
    if (x < plot.left - 0.1 || x > plot.left + plot.width + 0.1) return;
    parts.push(
      `<line x1="${x.toFixed(2)}" y1="${plot.top}" x2="${x.toFixed(2)}" y2="${plot.top + plot.height}" stroke="${CHART_COLORS.grid}" stroke-width="1"/>`,
    );
    parts.push(
      `<text x="${x.toFixed(2)}" y="${plot.top + plot.height + 19}" text-anchor="middle" font-size="${fontSize}" fill="${CHART_COLORS.muted}">${escapeXml(formatTickValue(tick, xScale.step))}</text>`,
    );
  });

  // Plot border
  parts.push(
    `<rect x="${plot.left}" y="${plot.top}" width="${plot.width}" height="${plot.height}" fill="none" stroke="${CHART_COLORS.axis}" stroke-width="1"/>`,
  );

  // Error bars
  for (const point of points) {
    const cx = toX(point.x);
    const cy = toY(point.y);
    if (point.xErr && point.xErr > 0) {
      const left = toX(point.x - point.xErr);
      const right = toX(point.x + point.xErr);
      parts.push(
        `<line x1="${left.toFixed(2)}" y1="${cy.toFixed(2)}" x2="${right.toFixed(2)}" y2="${cy.toFixed(2)}" stroke="${CHART_COLORS.dataSoft}" stroke-width="1.4"/>`,
        `<line x1="${left.toFixed(2)}" y1="${(cy - 3.5).toFixed(2)}" x2="${left.toFixed(2)}" y2="${(cy + 3.5).toFixed(2)}" stroke="${CHART_COLORS.dataSoft}" stroke-width="1.4"/>`,
        `<line x1="${right.toFixed(2)}" y1="${(cy - 3.5).toFixed(2)}" x2="${right.toFixed(2)}" y2="${(cy + 3.5).toFixed(2)}" stroke="${CHART_COLORS.dataSoft}" stroke-width="1.4"/>`,
      );
    }
    if (point.yErr && point.yErr > 0) {
      const top = toY(point.y + point.yErr);
      const bottom = toY(point.y - point.yErr);
      parts.push(
        `<line x1="${cx.toFixed(2)}" y1="${top.toFixed(2)}" x2="${cx.toFixed(2)}" y2="${bottom.toFixed(2)}" stroke="${CHART_COLORS.dataSoft}" stroke-width="1.4"/>`,
        `<line x1="${(cx - 3.5).toFixed(2)}" y1="${top.toFixed(2)}" x2="${(cx + 3.5).toFixed(2)}" y2="${top.toFixed(2)}" stroke="${CHART_COLORS.dataSoft}" stroke-width="1.4"/>`,
        `<line x1="${(cx - 3.5).toFixed(2)}" y1="${bottom.toFixed(2)}" x2="${(cx + 3.5).toFixed(2)}" y2="${bottom.toFixed(2)}" stroke="${CHART_COLORS.dataSoft}" stroke-width="1.4"/>`,
      );
    }
  }

  // Fit line
  if (options.fit) {
    const path = fitPath(options.fit, xScale, yScale, plot);
    if (path) {
      parts.push(
        `<clipPath id="plot-clip"><rect x="${plot.left}" y="${plot.top}" width="${plot.width}" height="${plot.height}"/></clipPath>`,
        `<path d="${path}" fill="none" stroke="${CHART_COLORS.fit}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" clip-path="url(#plot-clip)"/>`,
      );
    }
  }

  // Points
  for (const point of points) {
    parts.push(
      `<circle cx="${toX(point.x).toFixed(2)}" cy="${toY(point.y).toFixed(2)}" r="4.2" fill="${CHART_COLORS.data}" stroke="#ffffff" stroke-width="1.2"/>`,
    );
  }

  if (!hasData) {
    parts.push(
      `<text x="${plot.left + plot.width / 2}" y="${plot.top + plot.height / 2 - 6}" text-anchor="middle" font-size="${width < 480 ? 13 : 15}" font-weight="600" fill="${CHART_COLORS.muted}">Add data to see your graph</text>`,
      `<text x="${plot.left + plot.width / 2}" y="${plot.top + plot.height / 2 + 15}" text-anchor="middle" font-size="${fontSize}" fill="${CHART_COLORS.axis}">The axes will scale automatically</text>`,
    );
  }

  // Axis titles
  parts.push(
    `<text x="${plot.left + plot.width / 2}" y="${height - 13}" text-anchor="middle" font-size="${fontSize + 1}" font-weight="600" fill="${CHART_COLORS.ink}">${escapeXml(xLabel)}</text>`,
  );
  parts.push(
    `<text x="17" y="${plot.top + plot.height / 2}" text-anchor="middle" font-size="${fontSize + 1}" font-weight="600" fill="${CHART_COLORS.ink}" transform="rotate(-90 17 ${plot.top + plot.height / 2})">${escapeXml(yLabel)}</text>`,
  );

  // Title
  parts.push(
    `<text x="${width / 2}" y="29" text-anchor="middle" font-size="${titleSize}" font-weight="650" fill="${CHART_COLORS.ink}">${escapeXml(title)}</text>`,
  );

  // Legend
  if (hasData) {
    const legendWidth = Math.max(92, 18 + Math.max(dataLabel.length, fitName.length) * fontSize * 0.57);
    const legendX = plot.left + plot.width - legendWidth - 8;
    const legendY = plot.top + 8;
    const legendHeight = options.fit ? 42 : 24;
    parts.push(
      `<g opacity="0.96"><rect x="${legendX.toFixed(2)}" y="${legendY}" width="${legendWidth.toFixed(2)}" height="${legendHeight}" rx="7" fill="#ffffff" stroke="${CHART_COLORS.grid}"/></g>`,
      `<circle cx="${(legendX + 12).toFixed(2)}" cy="${legendY + 13}" r="3.6" fill="${CHART_COLORS.data}"/>`,
      `<text x="${(legendX + 21).toFixed(2)}" y="${legendY + 17}" font-size="${fontSize - 1}" fill="${CHART_COLORS.muted}">${escapeXml(dataLabel)}</text>`,
    );
    if (options.fit) {
      parts.push(
        `<line x1="${(legendX + 7).toFixed(2)}" y1="${legendY + 30}" x2="${(legendX + 17).toFixed(2)}" y2="${legendY + 30}" stroke="${CHART_COLORS.fit}" stroke-width="2.2"/>`,
        `<text x="${(legendX + 21).toFixed(2)}" y="${legendY + 34}" font-size="${fontSize - 1}" fill="${CHART_COLORS.muted}">${escapeXml(fitName)}</text>`,
      );
    }
  }

  parts.push('</g></svg>');
  return {
    svg: parts.join(''),
    hasData,
    plotWidth: plot.width,
    plotHeight: plot.height,
  };
}
