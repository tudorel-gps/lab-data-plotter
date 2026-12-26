import katex from 'katex';
import 'katex/dist/katex.min.css';
import './style.css';
import type { AppState, DataRow, FitModel, FitPoint, PaperSize } from './types';
import { FIT_MODELS } from './types';
import { collectPoints } from './lib/points';
import { initFeedback } from './lib/feedback';
import { parsePastedData, type ParsedPaste } from './lib/csv';
import { defaultChoice, fewValues, parseCsvTable, selectColumns, type ColumnChoice, type CsvTable } from './lib/csvTable';
import { blankRow, EXAMPLES, exampleDataset } from './lib/datasets';
import { performFit, type FitResult } from './lib/math';
import { buildFitPresentation } from './lib/presentation';
import { formatAxisValue, joinLabel } from './lib/format';
import {
  defaultState,
  clearStoredState,
  loadState,
  paperDefaults,
  paperPhysicalSize,
  saveState,
} from './lib/storage';
import {
  computeGraphPaperPlan,
  pointsInMm,
  formatScaleNumber,
  type GraphPaperPlan,
} from './lib/graphPaper';
import { renderGraphPaperSvg } from './lib/graphPaperSvg';
import { renderChart } from './lib/chart';
import {
  downloadBlob,
  downloadText,
  sanitizeFilename,
  svgDocument,
  svgToPngBlob,
} from './lib/export';

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element as T;
}

const ui = {
  title: byId<HTMLInputElement>('graph-title'),
  xName: byId<HTMLInputElement>('x-name'),
  xUnit: byId<HTMLInputElement>('x-unit'),
  yName: byId<HTMLInputElement>('y-name'),
  yUnit: byId<HTMLInputElement>('y-unit'),
  xColumnLabel: byId<HTMLSpanElement>('x-column-label'),
  yColumnLabel: byId<HTMLSpanElement>('y-column-label'),
  xErrorLabel: byId<HTMLSpanElement>('x-error-label'),
  yErrorLabel: byId<HTMLSpanElement>('y-error-label'),
  dataBody: byId<HTMLTableSectionElement>('data-body'),
  dataStatus: byId<HTMLParagraphElement>('data-status'),
  saveStatus: byId<HTMLParagraphElement>('save-status'),
  reset: byId<HTMLButtonElement>('reset-data'),
  addRow: byId<HTMLButtonElement>('add-row'),
  clearRows: byId<HTMLButtonElement>('clear-rows'),
  pasteArea: byId<HTMLTextAreaElement>('paste-area'),
  pasteStatus: byId<HTMLSpanElement>('paste-status'),
  importPaste: byId<HTMLButtonElement>('import-paste'),
  csvFile: byId<HTMLInputElement>('csv-file'),
  csvChooser: byId<HTMLDivElement>('csv-chooser'),
  csvSummary: byId<HTMLParagraphElement>('csv-summary'),
  csvX: byId<HTMLSelectElement>('csv-x'),
  csvY: byId<HTMLSelectElement>('csv-y'),
  csvXErr: byId<HTMLSelectElement>('csv-xerr'),
  csvYErr: byId<HTMLSelectElement>('csv-yerr'),
  csvWhereField: byId<HTMLLabelElement>('csv-where-field'),
  csvWhereLabel: byId<HTMLSpanElement>('csv-where-label'),
  csvWhere: byId<HTMLSelectElement>('csv-where'),
  csvPreview: byId<HTMLTableElement>('csv-preview'),
  csvImport: byId<HTMLButtonElement>('csv-import'),
  csvCancel: byId<HTMLButtonElement>('csv-cancel'),
  csvStatus: byId<HTMLSpanElement>('csv-status'),
  fitEmpty: byId<HTMLDivElement>('fit-empty'),
  fitOutput: byId<HTMLDivElement>('fit-output'),
  fitEquation: byId<HTMLDivElement>('fit-equation'),
  fitCoefficients: byId<HTMLDivElement>('fit-coefficients'),
  fitMeta: byId<HTMLDivElement>('fit-meta'),
  fitWarnings: byId<HTMLDivElement>('fit-warnings'),
  fitWeightBadge: byId<HTMLSpanElement>('fit-weight-badge'),
  fitMethodIntro: byId<HTMLParagraphElement>('fit-method-intro'),
  fitMethodFormula: byId<HTMLDivElement>('fit-method-formula'),
  chartFrame: byId<HTMLDivElement>('chart-frame'),
  chartHost: byId<HTMLDivElement>('chart-host'),
  exportSvg: byId<HTMLButtonElement>('export-svg'),
  exportPng: byId<HTMLButtonElement>('export-png'),
  paperSize: byId<HTMLSelectElement>('paper-size'),
  paperOrientation: byId<HTMLSelectElement>('paper-orientation'),
  paperWidth: byId<HTMLInputElement>('paper-width'),
  paperHeight: byId<HTMLInputElement>('paper-height'),
  zeroX: byId<HTMLInputElement>('zero-x'),
  zeroY: byId<HTMLInputElement>('zero-y'),
  paperBadge: byId<HTMLSpanElement>('paper-badge'),
  plotFieldLabel: byId<HTMLSpanElement>('plot-field-label'),
  guideXScale: byId<HTMLParagraphElement>('guide-x-scale'),
  guideYScale: byId<HTMLParagraphElement>('guide-y-scale'),
  guideXRange: byId<HTMLElement>('guide-x-range'),
  guideYRange: byId<HTMLElement>('guide-y-range'),
  guideWarnings: byId<HTMLDivElement>('guide-warnings'),
  guideHost: byId<HTMLDivElement>('guide-svg-host'),
  printGuide: byId<HTMLButtonElement>('print-guide'),
  exportGuideSvg: byId<HTMLButtonElement>('export-guide-svg'),
  exportGuidePng: byId<HTMLButtonElement>('export-guide-png'),
  toast: byId<HTMLDivElement>('toast'),
  printPageStyle: byId<HTMLStyleElement>('print-page-style'),
};

let state: AppState = loadState();
let renderTimer = 0;
let saveTimer = 0;
let toastTimer = 0;
let latestChart: { svg: string; width: number; height: number } | null = null;
let latestGuide: { svg: string; plan: GraphPaperPlan } | null = null;
let lastChartWidth = 0;
let dirty = false;
let loadedFromStorage = false;

function getStoredFlag(): boolean {
  try {
    return localStorage.getItem('lab-data-plotter:v1') !== null;
  } catch {
    return false;
  }
}
loadedFromStorage = getStoredFlag();

function renderMath(element: HTMLElement, tex: string, displayMode = true): void {
  try {
    katex.render(tex, element, {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
      output: 'html',
    });
  } catch {
    element.textContent = tex;
  }
}

function showToast(message: string, isError = false): void {
  window.clearTimeout(toastTimer);
  ui.toast.textContent = message;
  ui.toast.hidden = false;
  ui.toast.classList.toggle('is-error', isError);
  toastTimer = window.setTimeout(() => {
    ui.toast.hidden = true;
  }, 3800);
}

function scheduleRender(delay = 70): void {
  window.clearTimeout(renderTimer);
  renderTimer = window.setTimeout(() => renderAll(), delay);
}

function persistNow(): void {
  const ok = saveState(state);
  if (ok) {
    dirty = false;
    ui.saveStatus.textContent = `Saved locally at ${new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })}`;
  } else {
    ui.saveStatus.textContent = 'Autosave unavailable — data will not persist after you close this tab.';
  }
}

function scheduleSave(): void {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(persistNow, 260);
}

function markChanged(renderDelay = 70): void {
  dirty = true;
  scheduleSave();
  scheduleRender(renderDelay);
}

function displayLabel(name: string, unit: string, fallback: string): string {
  const trimmed = name.trim();
  if (!trimmed) return fallback;
  return unit.trim() ? `${trimmed} [${unit.trim()}]` : trimmed;
}

function syncHeaderLabels(): void {
  const x = displayLabel(state.dataset.xName, state.dataset.xUnit, 'x');
  const y = displayLabel(state.dataset.yName, state.dataset.yUnit, 'y');
  ui.xColumnLabel.textContent = x;
  ui.xColumnLabel.title = x;
  ui.yColumnLabel.textContent = y;
  ui.yColumnLabel.title = y;
  const xErr = displayLabel(`± ${state.dataset.xName || 'x'}`, state.dataset.xUnit, '± δx');
  const yErr = displayLabel(`± ${state.dataset.yName || 'y'}`, state.dataset.yUnit, '± δy');
  ui.xErrorLabel.textContent = xErr;
  ui.xErrorLabel.title = xErr;
  ui.yErrorLabel.textContent = yErr;
  ui.yErrorLabel.title = yErr;
}

function syncInputsFromState(): void {
  ui.title.value = state.dataset.title;
  ui.xName.value = state.dataset.xName;
  ui.xUnit.value = state.dataset.xUnit;
  ui.yName.value = state.dataset.yName;
  ui.yUnit.value = state.dataset.yUnit;
  const physical = paperPhysicalSize(state.paper.paper, state.paper.orientation);
  state.paper.widthMm = Math.min(state.paper.widthMm, physical.widthMm);
  state.paper.heightMm = Math.min(state.paper.heightMm, physical.heightMm);
  ui.paperSize.value = state.paper.paper;
  ui.paperOrientation.value = state.paper.orientation;
  ui.paperWidth.max = String(physical.widthMm);
  ui.paperHeight.max = String(physical.heightMm);
  ui.paperWidth.value = String(state.paper.widthMm);
  ui.paperHeight.value = String(state.paper.heightMm);
  ui.zeroX.checked = state.paper.includeZeroX;
  ui.zeroY.checked = state.paper.includeZeroY;
  document.querySelectorAll<HTMLInputElement>('input[name="fit-model"]').forEach((input) => {
    input.checked = input.value === state.fitModel;
  });
  syncHeaderLabels();
}

function makeInput(
  value: string,
  field: keyof DataRow,
  rowIndex: number,
  label: string,
): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'text';
  input.inputMode = 'decimal';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.value = value;
  input.dataset.field = field;
  input.setAttribute('aria-label', `${label}, row ${rowIndex + 1}`);
  return input;
}

function deleteButton(): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'row-delete';
  button.setAttribute('aria-label', 'Delete this row');
  button.title = 'Delete row';
  button.innerHTML =
    '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 6h12M8 3.5h4M6.2 6l.7 10h6.2l.7-10M8.5 9v4.5M11.5 9v4.5"/></svg>';
  return button;
}

function renderTable(): void {
  ui.dataBody.replaceChildren();
  state.dataset.rows.forEach((row, index) => {
    const tr = document.createElement('tr');
    tr.dataset.index = String(index);
    const numberCell = document.createElement('td');
    numberCell.className = 'row-number';
    numberCell.textContent = String(index + 1);
    tr.appendChild(numberCell);

    const xCell = document.createElement('td');
    xCell.appendChild(makeInput(row.x, 'x', index, 'x value'));
    tr.appendChild(xCell);

    const yCell = document.createElement('td');
    yCell.appendChild(makeInput(row.y, 'y', index, 'y value'));
    tr.appendChild(yCell);

    const xErrCell = document.createElement('td');
    xErrCell.appendChild(makeInput(row.xErr, 'xErr', index, 'x uncertainty'));
    tr.appendChild(xErrCell);

    const yErrCell = document.createElement('td');
    yErrCell.appendChild(makeInput(row.yErr, 'yErr', index, 'y uncertainty'));
    tr.appendChild(yErrCell);

    const actionCell = document.createElement('td');
    actionCell.className = 'row-action';
    actionCell.appendChild(deleteButton());
    tr.appendChild(actionCell);
    ui.dataBody.appendChild(tr);
  });
  syncHeaderLabels();
}

function setEmptyMessage(message: string): void {
  const paragraph = ui.fitEmpty.querySelector('p');
  if (paragraph) paragraph.textContent = message;
}

function renderFit(result: FitResult, pointCount: number): void {
  if (!result.ok) {
    ui.fitEmpty.hidden = false;
    ui.fitOutput.hidden = true;
    setEmptyMessage(
      pointCount < 2
        ? 'Enter at least two complete x–y pairs to see a fit.'
        : result.error,
    );
    ui.fitWeightBadge.textContent = 'No fit';
    return;
  }

  const presentation = buildFitPresentation(result, state.dataset);
  ui.fitEmpty.hidden = true;
  ui.fitOutput.hidden = false;
  ui.fitWeightBadge.textContent = presentation.weightedLabel;
  ui.fitWeightBadge.title = result.weighted
    ? 'Every point has a y-error; the fit is weighted by 1/σ².'
    : 'No complete y-errors were supplied; the fit is unweighted.';

  renderMath(ui.fitEquation, presentation.equationTex);
  ui.fitCoefficients.replaceChildren();
  for (const coefficient of presentation.coefficients) {
    const dl = document.createElement('dl');
    dl.className = 'coefficient';
    const dt = document.createElement('dt');
    dt.textContent = `${coefficient.symbol} · ${coefficient.label}`;
    const dd = document.createElement('dd');
    dd.textContent = coefficient.value;
    if (coefficient.unit) {
      const unit = document.createElement('small');
      unit.textContent = coefficient.unit;
      dd.appendChild(unit);
    } else if (coefficient.note) {
      const note = document.createElement('small');
      note.textContent = coefficient.note;
      dd.appendChild(note);
    }
    dl.append(dt, dd);
    ui.fitCoefficients.appendChild(dl);
  }

  ui.fitMeta.replaceChildren();
  for (const item of presentation.meta) {
    const chip = document.createElement('span');
    chip.className = 'meta-chip';
    const strong = document.createElement('strong');
    strong.textContent = item.value;
    chip.append(`${item.label} `, strong);
    ui.fitMeta.appendChild(chip);
  }

  ui.fitWarnings.replaceChildren();
  for (const warning of result.warnings) {
    const div = document.createElement('div');
    div.className = 'warning';
    div.textContent = warning;
    ui.fitWarnings.appendChild(div);
  }

  ui.fitMethodIntro.textContent = presentation.methodIntro;
  renderMath(ui.fitMethodFormula, presentation.methodTex);
}

function updateDataStatus(points: FitPoint[], collected: ReturnType<typeof collectPoints>): void {
  const parts: string[] = [];
  if (points.length === 0) parts.push('No complete points yet');
  else parts.push(`${points.length} complete point${points.length === 1 ? '' : 's'}`);
  if (collected.incompleteRows > 0) {
    parts.push(`${collected.incompleteRows} incomplete row${collected.incompleteRows === 1 ? '' : 's'}`);
  }
  if (collected.invalidRows > 0) {
    parts.push(`${collected.invalidRows} invalid row${collected.invalidRows === 1 ? '' : 's'}`);
  }
  if (collected.discardedErrors > 0) {
    parts.push(`${collected.discardedErrors} ignored error value${collected.discardedErrors === 1 ? '' : 's'}`);
  }
  ui.dataStatus.textContent = parts.join(' · ');
}

function chartSize(): { width: number; height: number } {
  const rawWidth = ui.chartFrame.clientWidth || 760;
  const width = Math.max(300, Math.min(980, Math.round(rawWidth - 2)));
  const height = width < 520
    ? Math.max(300, Math.min(440, Math.round(width * 0.95)))
    : Math.max(390, Math.min(570, Math.round(width * 0.61)));
  return { width, height };
}

function updateChart(points: FitPoint[], fit: FitResult): void {
  const size = chartSize();
  const result = renderChart({
    points,
    fit: fit.ok ? fit : null,
    title: state.dataset.title,
    xName: state.dataset.xName,
    xUnit: state.dataset.xUnit,
    yName: state.dataset.yName,
    yUnit: state.dataset.yUnit,
    width: size.width,
    height: size.height,
  });
  ui.chartHost.innerHTML = result.svg;
  latestChart = { svg: result.svg, width: size.width, height: size.height };
  lastChartWidth = size.width;
  const disabled = !result.hasData;
  ui.exportSvg.disabled = disabled;
  ui.exportPng.disabled = disabled;
}

function roundMm(value: number): string {
  return Number(value.toFixed(1)).toString();
}

function updateGuide(points: FitPoint[]): void {
  const plan = computeGraphPaperPlan({
    points,
    settings: state.paper,
    hasData: points.length > 0,
  });
  const svg = renderGraphPaperSvg(plan, {
    title: state.dataset.title,
    xName: state.dataset.xName,
    xUnit: state.dataset.xUnit,
    yName: state.dataset.yName,
    yUnit: state.dataset.yUnit,
  });
  latestGuide = { svg, plan };
  ui.guideHost.innerHTML = svg;
  setPrintPage();
  ui.paperBadge.textContent = `${state.paper.paper} ${state.paper.orientation}`;
  ui.paperBadge.title = `${plan.paperWidthMm} × ${plan.paperHeightMm} mm sheet`;
  ui.plotFieldLabel.textContent = `Grid ${roundMm(plan.gridWidthMm)} × ${roundMm(plan.gridHeightMm)} mm`;
  ui.guideXScale.textContent = `1 cm = ${formatScaleNumber(plan.x.perCm)}${state.dataset.xUnit ? ` ${state.dataset.xUnit}` : ''}  ·  1 mm = ${formatScaleNumber(plan.x.perMm)}${state.dataset.xUnit ? ` ${state.dataset.xUnit}` : ''}`;
  ui.guideYScale.textContent = `1 cm = ${formatScaleNumber(plan.y.perCm)}${state.dataset.yUnit ? ` ${state.dataset.yUnit}` : ''}  ·  1 mm = ${formatScaleNumber(plan.y.perMm)}${state.dataset.yUnit ? ` ${state.dataset.yUnit}` : ''}`;
  ui.guideXRange.textContent = `${formatAxisValue(plan.x.min)} → ${formatAxisValue(plan.x.max)}${state.dataset.xUnit ? ` ${state.dataset.xUnit}` : ''} (${plan.x.cmCount} cm)`;
  ui.guideYRange.textContent = `${formatAxisValue(plan.y.min)} → ${formatAxisValue(plan.y.max)}${state.dataset.yUnit ? ` ${state.dataset.yUnit}` : ''} (${plan.y.cmCount} cm)`;
  renderPointsMm(plan, points);
  ui.guideWarnings.replaceChildren();
  for (const warning of plan.warnings) {
    const div = document.createElement('div');
    div.className = 'warning';
    div.textContent = warning;
    ui.guideWarnings.appendChild(div);
  }
}

/** The table of points in millimetres from the grid's bottom-left corner, to the nearest 0.5 mm. */
function renderPointsMm(plan: GraphPaperPlan, points: FitPoint[]): void {
  const half = (mm: number) => (Math.round(mm * 2) / 2).toFixed(1);
  byId<HTMLTableCellElement>('points-mm-x').textContent = joinLabel(state.dataset.xName || 'x', state.dataset.xUnit);
  byId<HTMLTableCellElement>('points-mm-y').textContent = joinLabel(state.dataset.yName || 'y', state.dataset.yUnit);
  const rows = pointsInMm(plan, points).map((p, k) => {
    const tr = document.createElement('tr');
    for (const text of [String(k + 1), formatAxisValue(p.x), formatAxisValue(p.y), half(p.fromLeftMm), half(p.fromBottomMm)]) {
      const td = document.createElement('td');
      td.textContent = text;
      tr.append(td);
    }
    return tr;
  });
  byId<HTMLTableSectionElement>('points-mm-body').replaceChildren(...rows);
  byId<HTMLDetailsElement>('points-mm-box').hidden = points.length === 0;
}

function renderAll(): void {
  const collected = collectPoints(state.dataset);
  const fit = performFit(state.fitModel, collected.points);
  syncHeaderLabels();
  updateDataStatus(collected.points, collected);
  renderFit(fit, collected.points.length);
  updateChart(collected.points, fit);
  updateGuide(collected.points);
}

function initializeStaticFormulas(): void {
  document.querySelectorAll<HTMLElement>('.model-formula').forEach((span) => {
    const tex = span.dataset.tex ?? '';
    renderMath(span, tex, false);
  });
}

function currentDatasetTitle(): string {
  return (
    state.dataset.title.trim() ||
    `${joinLabel(state.dataset.yName, state.dataset.yUnit)} vs ${joinLabel(state.dataset.xName, state.dataset.xUnit)}`
  );
}

function downloadChartSvg(): void {
  if (!latestChart) return;
  const filename = `${sanitizeFilename(currentDatasetTitle(), 'lab-graph')}.svg`;
  downloadText(svgDocument(latestChart.svg), filename);
  showToast('Graph downloaded as SVG.');
}

async function downloadChartPng(): Promise<void> {
  if (!latestChart) return;
  try {
    const blob = await svgToPngBlob(latestChart.svg, latestChart.width, latestChart.height, 2.5);
    downloadBlob(blob, `${sanitizeFilename(currentDatasetTitle(), 'lab-graph')}.png`);
    showToast('Graph downloaded as PNG.');
  } catch (error) {
    showToast(error instanceof Error ? error.message : 'The PNG could not be created.', true);
  }
}

function downloadGuideSvg(): void {
  if (!latestGuide) return;
  downloadText(
    svgDocument(latestGuide.svg),
    `${sanitizeFilename(currentDatasetTitle(), 'graph-paper')}-graph-paper.svg`,
  );
  showToast('Graph-paper guide downloaded as SVG.');
}

function setPrintPage(): void {
  if (!latestGuide) return;
  const { paperWidthMm, paperHeightMm } = latestGuide.plan;
  ui.printPageStyle.textContent = `@page { size: ${paperWidthMm}mm ${paperHeightMm}mm; margin: 0; }`;
}

async function downloadGuidePng(): Promise<void> {
  if (!latestGuide) return;
  try {
    const dpi = 200;
    const widthPx = (latestGuide.plan.paperWidthMm / 25.4) * dpi;
    const heightPx = (latestGuide.plan.paperHeightMm / 25.4) * dpi;
    const blob = await svgToPngBlob(latestGuide.svg, widthPx, heightPx, 1);
    downloadBlob(
      blob,
      `${sanitizeFilename(currentDatasetTitle(), 'graph-paper')}-graph-paper.png`,
    );
    showToast('Graph-paper guide downloaded as PNG.');
  } catch (error) {
    showToast(error instanceof Error ? error.message : 'The guide could not be created.', true);
  }
}

function printGuide(): void {
  setPrintPage();
  window.print();
}

function updatePaperDefaults(): void {
  const defaults = paperDefaults(state.paper.paper, state.paper.orientation);
  state.paper.widthMm = defaults.widthMm;
  state.paper.heightMm = defaults.heightMm;
  ui.paperWidth.value = String(defaults.widthMm);
  ui.paperHeight.value = String(defaults.heightMm);
}

function resetAll(): void {
  if (!window.confirm('Reset all data and settings? This cannot be undone.')) return;
  state = defaultState();
  clearStoredState();
  syncInputsFromState();
  renderTable();
  renderAll();
  ui.pasteArea.value = '';
  ui.pasteStatus.textContent = '';
  dirty = false;
  ui.saveStatus.textContent = 'Reset complete. Autosave will resume on your next change.';
  showToast('Everything has been reset.');
}

function isFitModel(value: string): value is FitModel {
  return FIT_MODELS.some((model) => model.id === value);
}

function hasAnyData(): boolean {
  return state.dataset.rows.some(
    (row) => row.x.trim() || row.y.trim() || row.xErr.trim() || row.yErr.trim(),
  );
}

function applyLabels(): void {
  state.dataset.title = ui.title.value;
  state.dataset.xName = ui.xName.value;
  state.dataset.xUnit = ui.xUnit.value;
  state.dataset.yName = ui.yName.value;
  state.dataset.yUnit = ui.yUnit.value;
  syncHeaderLabels();
}

function importPaste(): void {
  const result = parsePastedData(ui.pasteArea.value);
  if (!result.ok) {
    ui.pasteStatus.textContent = result.error;
    showToast(result.error, true);
    return;
  }
  const data = result.data;
  applyImported(data);
  ui.pasteStatus.textContent = `Imported ${data.count} row${data.count === 1 ? '' : 's'}${data.hadHeader ? ' with column labels' : ''}.`;
  ui.pasteArea.value = '';
  showToast(`Imported ${data.count} data row${data.count === 1 ? '' : 's'}.`);
}

// ---- Opening a CSV file (shared Tefitzco CSV format) ----

let csvTable: CsvTable | null = null;
let csvName = '';

function columnOptions(select: HTMLSelectElement, table: CsvTable, chosen: number, optional: boolean): void {
  const options: HTMLOptionElement[] = [];
  if (optional) options.push(new Option('none', '-1', false, chosen === -1));
  table.columns.forEach((column, k) => {
    const label = column.header || column.name;
    options.push(new Option(label, String(k), false, k === chosen));
  });
  select.replaceChildren(...options);
}

function currentChoice(): ColumnChoice {
  const choice: ColumnChoice = {
    x: Number(ui.csvX.value),
    y: Number(ui.csvY.value),
    xErr: Number(ui.csvXErr.value),
    yErr: Number(ui.csvYErr.value),
  };
  if (!ui.csvWhereField.hidden && ui.csvWhere.value !== '') {
    const [column, value] = ui.csvWhere.value.split(':').map(Number);
    if (column !== undefined && value !== undefined && column >= 0) choice.where = { column, value };
  }
  return choice;
}

function renderCsvPreview(): void {
  if (!csvTable) return;
  const choice = currentChoice();
  const chosen = new Set([choice.x, choice.y, choice.xErr, choice.yErr]);
  const head = document.createElement('tr');
  csvTable.columns.forEach((column, k) => {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = column.header || column.name;
    if (chosen.has(k)) th.className = 'chosen';
    head.append(th);
  });
  const body: HTMLTableRowElement[] = [];
  for (let i = 0; i < Math.min(5, csvTable.rows); i += 1) {
    const tr = document.createElement('tr');
    csvTable.columns.forEach((column, k) => {
      const td = document.createElement('td');
      td.textContent = String(column.values[i]);
      if (chosen.has(k)) td.className = 'chosen';
      tr.append(td);
    });
    body.push(tr);
  }
  const thead = document.createElement('thead');
  thead.append(head);
  const tbody = document.createElement('tbody');
  tbody.append(...body);
  ui.csvPreview.replaceChildren(thead, tbody);
  const result = selectColumns(csvTable, choice);
  ui.csvStatus.textContent = result.ok ? `${result.data.count} points with this choice.` : result.error;
  ui.csvImport.disabled = !result.ok;
}

function openCsvTable(table: CsvTable, name: string): void {
  csvTable = table;
  csvName = name;
  const choice = defaultChoice(table);
  columnOptions(ui.csvX, table, choice.x, false);
  columnOptions(ui.csvY, table, choice.y, false);
  columnOptions(ui.csvXErr, table, choice.xErr, true);
  columnOptions(ui.csvYErr, table, choice.yErr, true);
  // A column with a few distinct values (a .step parameter, a run number) can pick one run.
  const whereOptions: HTMLOptionElement[] = [new Option('all rows', '', false, !choice.where)];
  table.columns.forEach((column, k) => {
    const values = fewValues(column);
    if (!values || k === choice.x || k === choice.y) return;
    for (const value of values) {
      const selected = choice.where?.column === k && choice.where.value === value;
      whereOptions.push(new Option(`${column.name} = ${value}`, `${k}:${value}`, false, selected));
    }
  });
  ui.csvWhere.replaceChildren(...whereOptions);
  ui.csvWhereField.hidden = whereOptions.length === 1;
  ui.csvWhereLabel.textContent = 'Rows';
  const source = table.comments.find((c) => c.startsWith('source:'));
  ui.csvSummary.textContent = `${name}: ${table.rows} row${table.rows === 1 ? '' : 's'}, ${table.columns.length} columns${source ? ` · ${source}` : ''}. Choose the columns to use.`;
  ui.csvChooser.hidden = false;
  renderCsvPreview();
}

function closeCsvChooser(): void {
  csvTable = null;
  ui.csvChooser.hidden = true;
  ui.csvFile.value = '';
}

async function openCsvFile(file: File): Promise<void> {
  if (/\.raw$/i.test(file.name)) {
    showToast('LTspice .raw files open in Tefitzco Plot (plot.tefitzco.com); export a CSV there and open it here.', true);
    ui.csvFile.value = '';
    return;
  }
  const result = parseCsvTable(await file.text());
  if (!result.ok) {
    showToast(`${file.name}: ${result.error}`, true);
    ui.csvFile.value = '';
    return;
  }
  openCsvTable(result.table, file.name);
}

function importCsvChoice(): void {
  if (!csvTable) return;
  const result = selectColumns(csvTable, currentChoice());
  if (!result.ok) {
    ui.csvStatus.textContent = result.error;
    return;
  }
  applyImported(result.data);
  showToast(`Imported ${result.data.count} points from ${csvName}.`);
  closeCsvChooser();
}

/** Puts imported rows and labels into the dataset and redraws everything. */
function applyImported(data: ParsedPaste): void {
  const previousAutoTitle = `${joinLabel(state.dataset.yName, state.dataset.yUnit)} vs ${joinLabel(state.dataset.xName, state.dataset.xUnit)}`;
  const exampleTitles = new Set(EXAMPLES.map((example) => example.title));
  const titleWasAutomatic =
    !state.dataset.title.trim() ||
    state.dataset.title === previousAutoTitle ||
    exampleTitles.has(state.dataset.title);
  state.dataset.rows = data.rows;
  if (data.xName !== undefined) state.dataset.xName = data.xName;
  if (data.xUnit !== undefined) state.dataset.xUnit = data.xUnit;
  if (data.yName !== undefined) state.dataset.yName = data.yName;
  if (data.yUnit !== undefined) state.dataset.yUnit = data.yUnit;
  if (titleWasAutomatic) {
    state.dataset.title = `${joinLabel(state.dataset.yName, state.dataset.yUnit)} vs ${joinLabel(state.dataset.xName, state.dataset.xUnit)}`;
  }
  syncInputsFromState();
  renderTable();
  renderAll();
  dirty = true;
  persistNow();
}

function loadExample(id: string): void {
  const example = EXAMPLES.find((item) => item.id === id);
  if (!example) return;
  if (
    hasAnyData() &&
    !window.confirm(`Replace the current data with the ${example.label} example?`)
  ) {
    return;
  }
  state.dataset = exampleDataset(example);
  state.fitModel = example.fitModel;
  syncInputsFromState();
  renderTable();
  renderAll();
  dirty = true;
  persistNow();
  showToast(`${example.label} example loaded.`);
}

function adjustPaperDimension(axis: 'width' | 'height'): void {
  const input = axis === 'width' ? ui.paperWidth : ui.paperHeight;
  const physical = paperPhysicalSize(state.paper.paper, state.paper.orientation);
  const max = axis === 'width' ? physical.widthMm : physical.heightMm;
  const current = axis === 'width' ? state.paper.widthMm : state.paper.heightMm;
  let parsed = Number(input.value);
  if (!Number.isFinite(parsed)) parsed = current;
  const clamped = Math.min(max, Math.max(60, Math.round(parsed * 2) / 2));
  if (clamped !== parsed) {
    showToast(
      `Usable ${axis} adjusted to ${clamped} mm. It must fit on the ${state.paper.paper} sheet.`,
    );
  }
  if (axis === 'width') state.paper.widthMm = clamped;
  else state.paper.heightMm = clamped;
  input.value = String(clamped);
  markChanged(0);
}

function attachEvents(): void {
  [ui.title, ui.xName, ui.xUnit, ui.yName, ui.yUnit].forEach((input) => {
    input.addEventListener('input', () => {
      applyLabels();
      markChanged(90);
    });
  });

  ui.dataBody.addEventListener('input', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    const field = target.dataset.field;
    if (field !== 'x' && field !== 'y' && field !== 'xErr' && field !== 'yErr') return;
    const rowElement = target.closest('tr');
    if (!rowElement) return;
    const index = Number(rowElement.dataset.index);
    const row = state.dataset.rows[index];
    if (!row) return;
    row[field] = target.value;
    markChanged(90);
  });

  ui.dataBody.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const button = target.closest<HTMLButtonElement>('.row-delete');
    if (!button) return;
    const rowElement = button.closest<HTMLTableRowElement>('tr');
    if (!rowElement) return;
    const index = Number(rowElement.dataset.index);
    if (!Number.isInteger(index)) return;
    state.dataset.rows.splice(index, 1);
    if (state.dataset.rows.length === 0) state.dataset.rows.push(blankRow());
    renderTable();
    markChanged(0);
  });

  ui.addRow.addEventListener('click', () => {
    state.dataset.rows.push(blankRow());
    renderTable();
    markChanged(0);
    const last = ui.dataBody.querySelector<HTMLInputElement>('tr:last-child input');
    last?.focus();
  });

  ui.clearRows.addEventListener('click', () => {
    if (!window.confirm('Clear every value in the table and keep the column labels?')) return;
    state.dataset.rows = state.dataset.rows.map(() => blankRow());
    renderTable();
    markChanged(0);
    showToast('Table values cleared.');
  });

  document.querySelectorAll<HTMLButtonElement>('[data-example]').forEach((button) => {
    button.addEventListener('click', () => loadExample(button.dataset.example ?? ''));
  });

  ui.importPaste.addEventListener('click', importPaste);
  ui.csvFile.addEventListener('change', () => {
    const file = ui.csvFile.files?.[0];
    if (file) void openCsvFile(file);
  });
  for (const select of [ui.csvX, ui.csvY, ui.csvXErr, ui.csvYErr, ui.csvWhere]) {
    select.addEventListener('change', renderCsvPreview);
  }
  ui.csvImport.addEventListener('click', importCsvChoice);
  ui.csvCancel.addEventListener('click', closeCsvChooser);

  document.querySelectorAll<HTMLInputElement>('input[name="fit-model"]').forEach((input) => {
    input.addEventListener('change', () => {
      if (!input.checked || !isFitModel(input.value)) return;
      state.fitModel = input.value;
      markChanged(0);
    });
  });

  ui.reset.addEventListener('click', resetAll);

  ui.exportSvg.addEventListener('click', downloadChartSvg);
  ui.exportPng.addEventListener('click', () => void downloadChartPng());
  ui.exportGuideSvg.addEventListener('click', downloadGuideSvg);
  ui.exportGuidePng.addEventListener('click', () => void downloadGuidePng());
  ui.printGuide.addEventListener('click', printGuide);

  ui.paperSize.addEventListener('change', () => {
    state.paper.paper = (ui.paperSize.value === 'A5' ? 'A5' : 'A4') as PaperSize;
    updatePaperDefaults();
    markChanged(0);
  });

  ui.paperOrientation.addEventListener('change', () => {
    state.paper.orientation = ui.paperOrientation.value === 'landscape' ? 'landscape' : 'portrait';
    updatePaperDefaults();
    markChanged(0);
  });

  ui.paperWidth.addEventListener('change', () => adjustPaperDimension('width'));
  ui.paperHeight.addEventListener('change', () => adjustPaperDimension('height'));

  ui.zeroX.addEventListener('change', () => {
    state.paper.includeZeroX = ui.zeroX.checked;
    markChanged(0);
  });
  ui.zeroY.addEventListener('change', () => {
    state.paper.includeZeroY = ui.zeroY.checked;
    markChanged(0);
  });

  window.addEventListener('beforeprint', setPrintPage);
  window.addEventListener('pagehide', () => {
    if (dirty) persistNow();
  });

  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const width = Math.round(entry.contentRect.width);
      if (width > 100 && Math.abs(width - lastChartWidth) > 4) {
        scheduleRender(90);
      }
    });
    observer.observe(ui.chartFrame);
  } else {
    window.addEventListener('resize', () => scheduleRender(120));
  }
}

function initialize(): void {
  initializeStaticFormulas();
  syncInputsFromState();
  renderTable();
  renderAll();
  attachEvents();
  if (loadedFromStorage) {
    ui.saveStatus.textContent = 'Saved data loaded from this browser.';
  } else {
    ui.saveStatus.textContent = 'Autosave is on in this browser.';
  }
}

initialize();

initFeedback('Lab Data Plotter');

// ---- offline (PWA) ---------------------------------------------------------------------------
// The service worker (written by the build, see src/lib/pwa.ts) keeps every file
// of the app, so it opens and works without a connection after the first
// visit. Only in the built site: in development the files change all the time.
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    // No offline copy (private window, blocked storage): the page still works online.
  });
}
