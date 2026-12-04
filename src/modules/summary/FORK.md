# summary-module-forked-from-smile-combinedreport

Read when syncing or comparing `src/modules/summary` with the separate SMILE-CombinedReport repo, for example when porting upstream changes.

## Upstream

- Sibling repo `SMILE-CombinedReport` (`c:\Users\james_ng2\Repositories\SMILE-CombinedReport`). Changes land there first.
- Path mapping: upstream `js/**` is flattened into the module root (upstream `js/data/x.js` is `src/modules/summary/data/x.js`). `config/`, `css/` and `vendor/` keep their names. Paths below use the upstream layout.

## Copied unchanged

- `js/data/**` (including `data/integrity.js`), `js/interpret/**`, `js/charts/**`, `js/util/**`
- `js/ui/identity.js`, `statusStrip.js`, `panelCommon.js`, `panelFA.js`, `panelSP.js`, `panelPLR.js`, `panelPD.js`
- `js/export/pdf/**`
- `config/**`
- `vendor/**`, including `papaparse.min.js`, which is retained because the default gviz source reads `window.Papa`
- `css/print.css`, `css/tokens.css`. `print.css` is kept for parity but `SummaryView.vue` does not attach it: it styles upstream's `print.html`, and its unscoped `body` rule (white background, `#111` text) hides text on the dark dashboard.
- `css/app.css`, with its `@import url('fonts.css')` line removed

## Excluded or removed

- `js/router.js`, `js/ui/picker.js`, `js/ui/loader.js`, `js/ui/integrity.js`, `js/export/csv.js`
- `js/export/printView.js` (its only consumer was `router.js`)
- `css/fonts.css` (replaced by `app/fontFaces.js`)
- Not copied: docs, tests, tools, `phase0-patches`, `apps-script`, `tests.html`, `index.html`, `print.html`, `.nojekyll`, `.git`, Markdown files

## Renamed or adapted

- `js/main.js` -> `app/main.js`: no router, picker, loader, CSV menu, integrity UI or auto-refresh. It selects the case from `participantId` and adds a PDF button.
- `js/vendorLoader.js` -> `app/vendorLoad.js`: ES module with `?url` imports and no CDN fallback. Script tags go into a module-owned container inside the mount element.
- `js/config.js` -> `config.js`: static `?url` imports, and `loadConfig()` takes no argument.
- `js/ui/toast.js` -> `ui/toast.js`: the host lives inside the mount element (`setToastMount` / `clearToastHost`).

## Case ID normalization

`NAME-DDMMYYYY` becomes `NAME - DDMMYYYY` using `^(.*?)\s*-\s*(\d{8})$` (`app/caseId.js`). The name part is passed through upstream `cleanName` (`data/normalise/names.js`: NFKC, whitespace collapsed, uppercased), because upstream builds `combinedId` from cleaned, uppercased sheet names. Without it, a mixed-case intake name such as `James Jonah Jameson` never matches and the view shows "No report found".

## Lint and format

- Upstream files in `src/modules/summary` are ignored in `.oxlintrc.json` and `.prettierignore`. Only `app/` and `__tests__/` are linted and formatted. Keep these rules when syncing.
- `data/**` and `config/**` must stay byte-identical to upstream.
