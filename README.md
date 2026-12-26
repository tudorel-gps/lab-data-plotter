# Lab Data Plotter

[![CI](https://github.com/tudorel-gps/lab-data-plotter/actions/workflows/ci.yml/badge.svg)](https://github.com/tudorel-gps/lab-data-plotter/actions/workflows/ci.yml)

A free, private, client‑side plotting tool for physics and electronics students.
Paste measurements, fit a curve, export a clean SVG or PNG, and print a
millimetre graph‑paper guide whose axes are already scaled for you.

Repository: **<https://github.com/tudorel-gps/lab-data-plotter>**  
Live version: **<https://lab.tefitzco.com>**

Part of the [Tefitzco tools](https://tefitzco.com).

## Role in the ecosystem

The Tefitzco tools form a chain. Each does one job and passes its data to the next as a CSV file in one shared format ([CSV-FORMAT.md](https://github.com/tudorel-gps/tefitzco-calc/blob/main/docs/CSV-FORMAT.md)):

```
filters → plot → lab → calc
```

- [Filter Studio](https://filters.tefitzco.com): design a filter: component values and the frequency response.
- [Tefitzco Plot](https://plot.tefitzco.com): present LTspice simulation results as report-ready plots.
- **Lab data plotter**: analyse measurements: fits with uncertainties, plots, a millimetre graph-paper guide. ← this tool
- [Tefitzco Calc](https://calc.tefitzco.com): calculate: formulas, units, complex numbers, uncertainties; plots only of functions and small tables.

What the Lab data plotter does **not** do: calculations with units, complex
numbers or formulas (use Calc), LTspice simulation results (use Plot, then
export a CSV and open it here with **Open CSV file…**).

## What it does

- **Data entry** — editable x / y table with optional ±x and ±y error columns.
  Paste directly from Excel, Google Sheets, CSV, or whitespace‑separated text.
  Column names and units are editable and appear on every axis.
- **Open CSV file…** — opens a CSV file (for example a "CSV of the data in
  view" from [Tefitzco Plot](https://plot.tefitzco.com)) in the shared
  Tefitzco CSV format: a preview of the first rows, a choice of the x, y, ±x
  and ±y columns, and for a `.step` export the choice of one run. Up to 1000
  points are imported. A `.raw` file gets a message pointing to Plot.
- **Examples** — one click loads Ohm's law or capacitor‑discharge data.
- **Least‑squares fits**
  - linear `y = ax + b` (ordinary or weighted by 1/σ²)
  - proportional `y = ax`
  - exponential `y = A·e^{bx}`
  - power law `y = A·x^b`
  - logarithmic `y = a·ln x + b`
  - slope/intercept uncertainties, R², degrees of freedom, and a note on the
    method used. Weighted fits are applied only when **every** point has a
    positive y‑error; x‑errors are drawn but not used in the fit.
- **SVG chart** — hand‑written SVG renderer: scatter points, x/y error bars,
  fit line, grid, title, axis labels and units. Export as SVG or high‑resolution
  PNG.
- **Printable graph‑paper guide** — choose A4/A5 and portrait/landscape, set the
  usable area (default A4 portrait 180 × 270 mm), and the app chooses whole
  centimetre squares plus a sensible per‑centimetre scale. Axis ranges and
  labels are drawn on the sheet. Export the guide as SVG/PNG or print it at
  100 % with a dynamically sized `@page` rule. **Points in millimetres**:
  a table of each point's distance from the grid's left and bottom edges
  (the axis minima), to the nearest 0.5 mm, for plotting by hand.
- **Works offline** — after the first visit the site keeps its files in the
  browser (a service worker written by the build) and opens without a
  connection; it can be installed as an app.
- **Autosave** — state is kept in `localStorage` inside `try`/`catch`. Reset
  clears everything. No cookies or accounts, and no network requests apart
  from cookie-free visit statistics (tefitzco-track and Cloudflare Web
  Analytics; see `public/privacy.html`).

## Development

Requires Node 20+ (developed with Node 24).

```sh
npm install
npm run dev        # Vite dev server
npm test           # Vitest unit tests
npm run lint       # oxlint, no warnings allowed
npm run build      # license notices, tsc --noEmit, vite build → dist/
npm run preview    # serve dist/ with the headers of public/_headers (CSP)
```

The build is fully static. `dist/` can be hosted anywhere.

## Deploying to Cloudflare Pages

- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Environment variable:** `NODE_VERSION` = `22`
- **Custom domain:** `lab.tefitzco.com`

`public/_headers` is copied into the build and sets a strict Content Security
Policy (`script-src 'self'`, local fonts/images only), `X-Frame-Options: DENY`,
and a no‑referrer policy. `/sw.js` (the offline service worker) is sent with
`Cache-Control: no-cache`, so a new deploy is picked up on the next visit.

## Project layout

```
index.html               static page markup
src/main.ts              state, UI wiring, exports, print
src/style.css            responsive + print styles
src/lib/math.ts          least‑squares and linearised fits
src/lib/format.ts        significant figures, scientific notation, parsing
src/lib/chart.ts         SVG chart renderer
src/lib/graphPaper.ts    automatic graph‑paper scale planning
src/lib/graphPaperSvg.ts printable guide renderer
src/lib/csv.ts           paste/CSV parser
src/lib/csvTable.ts      CSV files: columns, column choice, .step runs
src/lib/fixtures/        real CSV exports from Tefitzco Plot (tests)
src/lib/pwa.ts           offline service worker (written by the build)
src/site.test.ts         footer, role and chain links on the page
scripts/licenses.mjs     writes public/LICENSE.txt and THIRD_PARTY_LICENSES.txt
scripts/icons.mjs        draws the app icons in public/
src/lib/storage.ts       localStorage load/save/reset
src/lib/export.ts        download and SVG→PNG helpers
src/**/*.test.ts         Vitest unit tests
```

## Uncertainty convention

An uncertainty is shown to two significant figures when its leading digit is
1 or 2, otherwise to one significant figure; the measured value is rounded to
the same decimal place. Very large or small values switch to scientific
notation. These rules live in `src/lib/format.ts` and are covered by tests.

## Privacy

Everything runs in the browser. Data is never uploaded and there is no
backend. The only persistence is `localStorage` on your own device, which you
can clear with the Reset button or your browser's site‑data settings.

## License

MIT — see [LICENSE](./LICENSE). KaTeX is bundled under its own MIT license
and its fonts under the SIL Open Font License; `npm run build` writes both
notices to `THIRD_PARTY_LICENSES.txt`, linked from the footer.
