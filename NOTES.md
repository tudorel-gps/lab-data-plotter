# Notes

Status, decisions and known issues of the Lab data plotter. Keep this file
current with every change.

## Role

One of the Tefitzco tools (see "Role in the ecosystem" in the README):
it **analyses measurements**: fits with uncertainties, clean plots, a
graph-paper guide. It does not calculate with units (Tefitzco Calc) and
does not read LTspice files (Tefitzco Plot); data comes in by typing,
pasting or a CSV file in the shared format (tefitzco-calc
docs/CSV-FORMAT.md).

## Status

Live at lab.tefitzco.com (Cloudflare Pages project `tefitzco-lab`,
connected to GitHub `main`: every push deploys; build `npm run build`,
output `dist`).
Checked on 13 December 2026: 72 tests, lint and build pass; in a browser
under the real CSP: a known linear regression (unweighted and weighted)
matches a Python reference; the graph-paper guide's scale and the points
in mm match values worked by hand; a Plot export of a resistor divider
fits to slope 0.6666644 (theory 2/3).

## Decisions

- **CSV files** (`src/lib/csvTable.ts`): the file is read whole (up to
  200 000 rows) for the preview and the column choice, then at most 1000
  points are imported, the same limit as pasting. x defaults to the column
  named in Plot's `# range:` comment; a column with few distinct values
  before x (a `.step` parameter) becomes a run selector.
- **Points in mm**: distance = (value − axis minimum) / (units per mm),
  rounded to 0.5 mm, which is what can be marked on graph paper.
- **Offline**: `src/lib/pwa.ts` and the plugin in vite.config.ts, copied
  from Tefitzco Calc. Pages come from the network first, files from the
  cache first; caches of older builds are deleted.

## Known issues and gaps (listed honestly)

- English only, light theme only: the other Tefitzco tools are EN/RO with
  a dark theme.
- No PDF or CSV export of the data (SVG and PNG only).
- No CONTRIBUTING.md, code of conduct or SECURITY.md yet, unlike the other
  Tefitzco repositories.
- Offline mode is tested with fakes of the browser's caches; it was not
  verified offline in a real browser (the app's built-in browser pane loads
  scripts around the service worker; Calc, already live, behaves the same
  there).
- Not tested in Firefox or Safari, or on a physical phone (only a 375 px
  window in a Chromium-based browser).
