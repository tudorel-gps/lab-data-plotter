# Lab Data Plotter

[![CI](https://github.com/tudorel-gps/lab-data-plotter/actions/workflows/ci.yml/badge.svg)](https://github.com/tudorel-gps/lab-data-plotter/actions/workflows/ci.yml)

A free, private, client‑side plotting tool for physics and electronics students.
Paste measurements, fit a curve, export a clean SVG or PNG, and print a
millimetre graph‑paper guide whose axes are already scaled for you.

Repository: **<https://github.com/tudorel-gps/lab-data-plotter>**  
Deployment target: **<https://lab.tefitzco.com>**

## What it does

- **Data entry** — editable x / y table with optional ±x and ±y error columns.
  Paste directly from Excel, Google Sheets, CSV, or whitespace‑separated text.
  Column names and units are editable and appear on every axis.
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
  100 % with a dynamically sized `@page` rule.
- **Autosave** — state is kept in `localStorage` inside `try`/`catch`. Reset
  clears everything. No cookies, accounts, analytics, or network requests.

## Development

Requires Node 20+ (developed with Node 24).

```sh
npm install
npm run dev        # Vite dev server
npm test           # Vitest unit tests
npm run build      # tsc --noEmit && vite build → dist/
npm run preview    # preview the production build
```

The build is fully static. `dist/` can be hosted anywhere.

## Deploying to Cloudflare Pages

- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Custom domain:** `lab.tefitzco.com`

`public/_headers` is copied into the build and sets a strict Content Security
Policy (`script-src 'self'`, local fonts/images only), `X-Frame-Options: DENY`,
and a no‑referrer policy.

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

MIT — see [LICENSE](./LICENSE). KaTeX is bundled under its own MIT license.
