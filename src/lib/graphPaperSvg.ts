import type { GraphPaperPlan } from './graphPaper';
import { formatScaleNumber } from './graphPaper';
import { escapeXml } from './chart';
import { joinLabel } from './format';

export interface GraphPaperLabels {
  title: string;
  xName: string;
  xUnit: string;
  yName: string;
  yUnit: string;
}

const COLORS = {
  paper: '#ffffff',
  gridMinor: '#d6e5dc',
  gridMajor: '#9dc5b1',
  axis: '#1d4652',
  ink: '#17343c',
  muted: '#67787b',
  workArea: '#eadfce',
} as const;

function clampText(text: string, maxLength: number): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLength) return trimmed;
  return `${trimmed.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}

function tickLabel(value: number, step: number): string {
  // Local formatter avoids giving every graph-paper tick a unit suffix.
  if (Math.abs(value) < 1e-12) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e5 || abs < 1e-4) {
    const exponent = Math.floor(Math.log10(abs));
    const mantissa = value / 10 ** exponent;
    return `${Number(mantissa.toPrecision(3))}×10${String(exponent)
      .split('')
      .map((ch) => ({ '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' })[ch] ?? ch)
      .join('')}`;
  }
  const stepExponent = Math.floor(Math.log10(step) + 1e-12);
  const stepMantissa = step / 10 ** stepExponent;
  const decimals = Math.min(
    6,
    Math.max(0, -stepExponent) + (Math.abs(stepMantissa - 2.5) < 1e-9 ? 1 : 0),
  );
  let text = value.toFixed(decimals);
  if (text.startsWith('-0') && Number(text) === 0) text = text.slice(1);
  return text;
}

export function renderGraphPaperSvg(plan: GraphPaperPlan, labels: GraphPaperLabels): string {
  const xLabel = joinLabel(labels.xName || 'x', labels.xUnit) || 'x';
  const yLabel = joinLabel(labels.yName || 'y', labels.yUnit) || 'y';
  const title = clampText(labels.title || `${yLabel} vs ${xLabel}`, 72);
  const font = `font-family="ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"`;
  const xUnit = labels.xUnit.trim();
  const yUnit = labels.yUnit.trim();
  const xScaleLabel = xUnit ? `1 cm = ${formatScaleNumber(plan.x.perCm)} ${xUnit}` : `1 cm = ${formatScaleNumber(plan.x.perCm)}`;
  const xMinorLabel = xUnit ? `1 mm = ${formatScaleNumber(plan.x.perMm)} ${xUnit}` : `1 mm = ${formatScaleNumber(plan.x.perMm)}`;
  const yScaleLabel = yUnit ? `1 cm = ${formatScaleNumber(plan.y.perCm)} ${yUnit}` : `1 cm = ${formatScaleNumber(plan.y.perCm)}`;

  const gridRight = plan.gridLeftMm + plan.gridWidthMm;
  const gridBottom = plan.gridTopMm + plan.gridHeightMm;
  const usableRight = plan.sheetLeftMm + plan.usableWidthMm;
  const usableBottom = plan.sheetTopMm + plan.usableHeightMm;
  const tickFont = 2.55;
  const axisFont = 2.9;
  const scaleFont = 2.15;
  const parts: string[] = [];

  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${plan.paperWidthMm}mm" height="${plan.paperHeightMm}mm" viewBox="0 0 ${plan.paperWidthMm} ${plan.paperHeightMm}" role="img" aria-label="${escapeXml(`Graph-paper guide. ${xLabel} from ${tickLabel(plan.x.min, plan.x.perCm)} to ${tickLabel(plan.x.max, plan.x.perCm)}, ${yLabel} from ${tickLabel(plan.y.min, plan.y.perCm)} to ${tickLabel(plan.y.max, plan.y.perCm)}.`)}">`,
  );
  parts.push(`<title>Graph-paper guide</title>`);
  parts.push(
    `<desc>${escapeXml('A printable millimetre graph-paper guide with labelled centimetre scales and the selected axis ranges.')}</desc>`,
  );
  parts.push(`<rect width="${plan.paperWidthMm}" height="${plan.paperHeightMm}" fill="${COLORS.paper}"/>`);
  parts.push(`<g ${font}>`);

  // Subtle outline showing the sheet's usable area.
  parts.push(
    `<rect x="${plan.sheetLeftMm.toFixed(2)}" y="${plan.sheetTopMm.toFixed(2)}" width="${plan.usableWidthMm.toFixed(2)}" height="${plan.usableHeightMm.toFixed(2)}" fill="none" stroke="${COLORS.workArea}" stroke-width="0.25" stroke-dasharray="1.4 1.2"/>`,
  );

  // Millimetre grid. One line per mm is intentional: this is the hand-plotting aid.
  const minorPath: string[] = [];
  const majorPath: string[] = [];
  const xMinorCount = Math.round(plan.gridWidthMm);
  const yMinorCount = Math.round(plan.gridHeightMm);
  for (let index = 0; index <= xMinorCount; index += 1) {
    const x = plan.gridLeftMm + index;
    if (index % 10 === 0) {
      majorPath.push(`M${x.toFixed(2)},${plan.gridTopMm.toFixed(2)}V${gridBottom.toFixed(2)}`);
    } else {
      minorPath.push(`M${x.toFixed(2)},${plan.gridTopMm.toFixed(2)}V${gridBottom.toFixed(2)}`);
    }
  }
  for (let index = 0; index <= yMinorCount; index += 1) {
    const y = plan.gridTopMm + index;
    if (index % 10 === 0) {
      majorPath.push(`M${plan.gridLeftMm.toFixed(2)},${y.toFixed(2)}H${gridRight.toFixed(2)}`);
    } else {
      minorPath.push(`M${plan.gridLeftMm.toFixed(2)},${y.toFixed(2)}H${gridRight.toFixed(2)}`);
    }
  }
  parts.push(
    `<path d="${minorPath.join('')}" fill="none" stroke="${COLORS.gridMinor}" stroke-width="0.16"/>`,
    `<path d="${majorPath.join('')}" fill="none" stroke="${COLORS.gridMajor}" stroke-width="0.28"/>`,
  );

  // Axes and arrows
  parts.push(
    `<line x1="${plan.gridLeftMm.toFixed(2)}" y1="${gridBottom.toFixed(2)}" x2="${(gridRight + 1.8).toFixed(2)}" y2="${gridBottom.toFixed(2)}" stroke="${COLORS.axis}" stroke-width="0.55"/>`,
    `<line x1="${plan.gridLeftMm.toFixed(2)}" y1="${gridBottom.toFixed(2)}" x2="${plan.gridLeftMm.toFixed(2)}" y2="${(plan.gridTopMm - 1.8).toFixed(2)}" stroke="${COLORS.axis}" stroke-width="0.55"/>`,
    `<path d="M${(gridRight + 3.8).toFixed(2)},${gridBottom.toFixed(2)} L${(gridRight + 1.4).toFixed(2)},${(gridBottom - 1).toFixed(2)} L${(gridRight + 1.4).toFixed(2)},${(gridBottom + 1).toFixed(2)}Z" fill="${COLORS.axis}"/>`,
    `<path d="M${plan.gridLeftMm.toFixed(2)},${(plan.gridTopMm - 3.8).toFixed(2)} L${(plan.gridLeftMm - 1).toFixed(2)},${(plan.gridTopMm - 1.4).toFixed(2)} L${(plan.gridLeftMm + 1).toFixed(2)},${(plan.gridTopMm - 1.4).toFixed(2)}Z" fill="${COLORS.axis}"/>`,
  );

  // Tick labels along the edges.
  for (let index = 0; index <= plan.x.cmCount; index += 1) {
    const x = plan.gridLeftMm + index * 10;
    const value = plan.x.min + index * plan.x.perCm;
    parts.push(
      `<line x1="${x.toFixed(2)}" y1="${gridBottom.toFixed(2)}" x2="${x.toFixed(2)}" y2="${(gridBottom + 1.15).toFixed(2)}" stroke="${COLORS.axis}" stroke-width="0.3"/>`,
      `<text x="${x.toFixed(2)}" y="${(gridBottom + 3.85).toFixed(2)}" text-anchor="middle" font-size="${tickFont}" fill="${COLORS.muted}">${escapeXml(tickLabel(value, plan.x.perCm))}</text>`,
    );
  }
  for (let index = 0; index <= plan.y.cmCount; index += 1) {
    const y = gridBottom - index * 10;
    const value = plan.y.min + index * plan.y.perCm;
    parts.push(
      `<line x1="${(plan.gridLeftMm - 1.15).toFixed(2)}" y1="${y.toFixed(2)}" x2="${plan.gridLeftMm.toFixed(2)}" y2="${y.toFixed(2)}" stroke="${COLORS.axis}" stroke-width="0.3"/>`,
      `<text x="${(plan.gridLeftMm - 2.5).toFixed(2)}" y="${(y + tickFont * 0.35).toFixed(2)}" text-anchor="end" font-size="${tickFont}" fill="${COLORS.muted}">${escapeXml(tickLabel(value, plan.y.perCm))}</text>`,
    );
  }

  // Axis names and printed scale keys.
  const xCenter = plan.gridLeftMm + plan.gridWidthMm / 2;
  parts.push(
    `<text x="${xCenter.toFixed(2)}" y="${(gridBottom + 7.25).toFixed(2)}" text-anchor="middle" font-size="${axisFont}" font-weight="650" fill="${COLORS.ink}">${escapeXml(xLabel)}</text>`,
    `<text x="${xCenter.toFixed(2)}" y="${(gridBottom + 10.25).toFixed(2)}" text-anchor="middle" font-size="${scaleFont}" fill="${COLORS.muted}">${escapeXml(`${xScaleLabel}  ·  ${xMinorLabel}`)}</text>`,
  );
  const yCenter = plan.gridTopMm + plan.gridHeightMm / 2;
  const yAxisX = plan.sheetLeftMm + 3.4;
  parts.push(
    `<text x="${yAxisX.toFixed(2)}" y="${yCenter.toFixed(2)}" text-anchor="middle" font-size="${axisFont}" font-weight="650" fill="${COLORS.ink}" transform="rotate(-90 ${yAxisX.toFixed(2)} ${yCenter.toFixed(2)})">${escapeXml(`${yLabel}  ·  ${yScaleLabel}`)}</text>`,
  );

  // Title
  parts.push(
    `<text x="${(plan.sheetLeftMm + plan.usableWidthMm / 2).toFixed(2)}" y="${(plan.sheetTopMm + 5.3).toFixed(2)}" text-anchor="middle" font-size="4.3" font-weight="650" fill="${COLORS.ink}">${escapeXml(title)}</text>`,
  );

  // Footer note sits in the bottom margin of the working area.
  parts.push(
    `<text x="${usableRight.toFixed(2)}" y="${(usableBottom - 1.2).toFixed(2)}" text-anchor="end" font-size="1.75" fill="${COLORS.muted}" opacity="0.55">lab.tefitzco.com · print at 100%</text>`,
  );

  parts.push('</g></svg>');
  return parts.join('');
}
