# Changelog

All notable changes to this project are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- "Feedback" link in the footer: a small panel with an email link (subject and
  an empty template) and the address to copy. Nothing is sent by the page.
- **Open CSV file…**: opens a CSV file in the shared Tefitzco CSV format
  (for example an export from Tefitzco Plot), with a preview, a choice of
  x, y, ±x and ±y columns, and a choice of run for `.step` exports. Tested
  on real Plot exports (`src/lib/fixtures/`).
- Graph-paper guide: a table of the points in millimetres from the grid's
  bottom-left corner, to the nearest 0.5 mm.
- Family: the page states the role, what the tool does not do and the
  chain filters → plot → lab → calc; the standard Tefitzco footer (contact,
  GitHub, MIT license, third-party licenses); README "Role in the
  ecosystem".
- Works offline and can be installed as an app (manifest, icons, a service
  worker written by the build, the same approach as Tefitzco Calc).
- `npm run lint` (oxlint, no warnings allowed); `npm run build` writes
  LICENSE.txt and THIRD_PARTY_LICENSES.txt (KaTeX and its fonts).
- `npm run preview` sends the headers of `public/_headers`, so the CSP is
  tested locally.

### Fixed

- Offline mode works on the live site: the page is stored as `./`, because
  Cloudflare redirects `/index.html` and browsers refuse a redirected page.
- An unused variable in the proportional fit (`src/lib/math.ts`).
