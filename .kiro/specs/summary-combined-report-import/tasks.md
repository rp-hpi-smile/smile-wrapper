# Implementation Plan: Summary Combined Report Import

## Overview

Fork `SMILE-CombinedReport` into `src/modules/summary` (JavaScript, ES modules), trimmed to case panels and PDF export. Then replace the placeholder `src/views/SummaryView.vue` with a host that follows the `PlrView.vue` pattern. Steps: copy and trim files, adapt config, vendor and font loading for Vite, write the new `app/main.js` entry, wire the view, then test and verify the build.

## Tasks

- [x] 1. Copy and trim the Combined Report files into `src/modules/summary`
  - Copy `js/` (flattened into the module root, excluding `router.js`, `main.js`, `vendorLoader.js`), `config/`, `css/` and `vendor/` from `c:\Users\james_ng2\Repositories\SMILE-CombinedReport` into `src/modules/summary`
  - Exclude `docs`, `tests`, `tools`, `phase0-patches`, `apps-script`, `tests.html`, `index.html`, `print.html`, `.nojekyll`, `.git` and all Markdown files
  - Delete `ui/picker.js`, `ui/loader.js`, `ui/integrity.js`, `export/csv.js`, and `css/fonts.css` (keep `vendor/papaparse.min.js`: the default gviz source reads `window.Papa` via `data/sources/csvParse.js`)
  - Grep the retained code for imports of the deleted files and for any other imports of `router.js`; resolve each so no import is left dangling (open items 1 to 3)
  - Keep `data/**` (including `data/integrity.js`) and `config/**` byte-identical to upstream
  - Remove the `@import url('fonts.css')` line from `css/app.css`
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 7.1, 7.2, 8.1, 8.2, 8.3_

- [x] 2. Adapt resolution of config, vendor and font URLs for Vite
  - [x] 2.1 Adapt `config.js` to static `?url` imports
    - Import each of the 12 config JSON files with `?url`, keep the `FILES` map and the `getJSON` retry
    - Change `loadConfig()` to take no `baseUrl` argument
    - _Requirements: 8.4_

  - [x] 2.2 Create `app/vendorLoad.js`
    - Export `ensureVendors()` that imports the five vendor scripts (including `papaparse.min.js`) with `?url` and injects classic `<script>` tags, skipping libraries already present on `window`
    - Append script tags to a module-owned container (not `document.head`) and track them so `destroy()` can remove them
    - Drop the CDN and SRI fallback
    - _Requirements: 3.3, 5.3, 6.3, 8.5_

  - [x] 2.3 Create `app/fontFaces.js`
    - Export `fontFacesCss`, a string of `@font-face` rules for Orbitron (400, 500, 700, 900) and Exo 2 (300, 400, 500, 600, 700) built from `?url` imports of `vendor/fonts/*.woff2`
    - Check the font file names against the copied `vendor/fonts` directory
    - _Requirements: 4.1, 6.3, 8.5_

  - [x] 2.4 Adapt `ui/toast.js` to use a host inside the mount element
    - Replace `document.body` and `getElementById('toasts')` usage with a host created under a module-level mount reference, set by `init` and cleared by `destroy`
    - _Requirements: 3.3_

- [x] 3. Implement the module entry and case selection
  - [x] 3.1 Create `app/caseId.js` with `normalizeCaseId(participantId)`
    - Use `^(.*?)\s*-\s*(\d{8})$` to turn `NAME-DDMMYYYY` into `NAME - DDMMYYYY`, and return the trimmed input unchanged otherwise
    - _Requirements: 2.3_

  - [x] 3.2 Create `app/main.js` exporting `init(mountEl, { participantId })` and `destroy()`
    - In `init`: call `loadConfig()`, `setTimeZone`, `ensureVendors()`, `createSource(...)`, `fetchAll(() => {})` and `buildDataset(...)`, matching the upstream pipeline calls and dropping the `?source=` override
    - Find the case with `dataset.cases.find(c => c.combinedId === normalizeCaseId(participantId))`
    - Render identity, status strip, FA, Speech, PLR and Pronator Drift panels into `mountEl` with the existing render functions
    - Render a "no report found for <id>" message when no case matches
    - Render an error message with the failure reason when config, vendor or data loading fails
    - Do not use a router, hashchange listener, picker, filter bar, top bar, CSV menu, footer or auto-refresh timer
    - In `destroy`: call `destroyCharts()`, remove added script tags and the toast host, call `mountEl.replaceChildren()`, and reset module-level references so a later `init` renders fresh
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.7, 3.1, 3.2, 3.3, 3.7, 5.1, 5.2, 5.3, 7.1, 7.3, 7.4_

  - [x] 3.3 Add PDF export control and handler in `app/main.js`
    - Render a PDF export button inside `mountEl`
    - On click, call the retained `export/pdf` code for the selected case and download the result
    - On failure, show an error message with the failure reason through the in-module toast host, re-enable the button, and remove the upstream `print.html` fallback
    - _Requirements: 6.1, 6.2, 6.3, 6.4_

- [x] 4. Replace `src/views/SummaryView.vue`
  - [x] 4.1 Rewrite the view following `src/views/modules/PlrView.vue`
    - Read `participant_id` from the session store
    - Import `app.css` with `?inline`, import `fontFacesCss` statically, and attach both through `attachViewStyles(..., 'summary')`, detaching on unmount. Do not attach `print.css`: it styles upstream's `print.html` and its unscoped `body` rule hides text on the dark dashboard
    - Show a "register a participant first" message and skip loading the module when `participant_id` is empty
    - Dynamically `import('@/modules/summary/app/main.js')` in `onMounted`, skip `init` if the view was unmounted during the import, and call `destroy()` in `onBeforeUnmount`
    - Check how `PlrView.vue` handles the `@` alias and `attachViewStyles` signature, and match it
    - _Requirements: 2.1, 2.6, 3.4, 3.5, 3.6, 4.1, 4.2, 4.3, 4.4_

- [x] 5. Checkpoint - Ensure the app builds
  - Run `npm run build` and fix errors that originate in `src/modules/summary` or `src/views/SummaryView.vue`
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Add test tooling and tests
  - [x] 6.1 Add Vitest, jsdom, `@vue/test-utils` and `fast-check` as dev dependencies
    - Add a `test` script (`vitest --run`) and a Vitest config that reuses the Vite config and the jsdom environment
    - Confirm the build and linters still work with the new config
    - _Requirements: 8.6, 8.7_

  - [x] 6.2 Write property test for case ID normalization
    - **Property 1: Case ID normalization is idempotent and well-formed**
    - **Validates: Requirements 2.3**

  - [x] 6.3 Write unit tests for `normalizeCaseId`
    - Cover `YU XI-04112026` to `YU XI - 04112026`, an already-canonical ID, a name containing a hyphen, and empty input
    - _Requirements: 2.3_

  - [x] 6.4 Write property test for case selection
    - **Property 2: Matching case selection**
    - Stub the data pipeline and panel renderers so the test covers only the match and not-found branching
    - **Validates: Requirements 2.2, 2.4, 2.5**

  - [x] 6.5 Write property tests for init and destroy lifecycle
    - **Property 5: Destroy leaves no module state or DOM behind**
    - **Property 6: Re-init after destroy produces a fresh render with no stale state**
    - **Validates: Requirements 3.2, 3.3, 3.7**

  - [x] 6.6 Write property test for missing panel data
    - **Property 8: Rendered panels match data presence**
    - Generate case fixtures that lack 1 to 4 of the FA, Speech, PLR and Pronator Drift records
    - **Validates: Requirements 5.2**

  - [x] 6.7 Write unit tests for `SummaryView.vue`
    - Empty `participant_id` shows the register message and does not import the module (Property 3, Requirements 2.6)
    - Style tags with `data-view-style="summary"` are present while mounted and absent after unmount (Property 7, Requirements 4.2, 4.3, 4.4)
    - Unmount before the dynamic import resolves skips `init` (Requirements 3.5)
    - _Requirements: 2.6, 3.4, 3.5, 4.2, 4.3, 4.4_

  - [x] 6.8 Write unit tests for module error paths and hash behavior
    - Data-source failure shows the failure reason in the mount element (Property 4, Requirements 2.7)
    - PDF generation failure shows the failure reason and re-enables the control (Property 9, Requirements 6.4)
    - `location.hash` is unchanged and no `hashchange` listener is added across render, export and error paths (Property 10, Requirements 7.3, 7.4)
    - _Requirements: 2.7, 6.4, 7.3, 7.4_

  - [x] 6.9 Write smoke test for config resolution
    - Assert all 12 `FILES` entries in `config.js` resolve to non-empty URL strings and that no file under `src/modules/summary` imports `router.js`
    - _Requirements: 7.2, 8.4_

- [x] 7. Verify build, lint and base-path resolution
  - Run `npm run build` and confirm no errors from `src/modules/summary`
  - Run `npm run lint` and `npm run format`, and confirm no new errors for `src/views/SummaryView.vue` (the copied upstream files may be excluded from lint and format config if they produce errors, matching how `src/modules/plr` is treated)
  - Inspect the build output to confirm config JSON, vendor scripts and fonts are emitted as assets with URLs that include the configured `base` (Property 11)
  - _Requirements: 8.4, 8.5, 8.6, 8.7_

- [x] 8. Record the fork
  - Create the Fork_Record memory titled `summary-module-forked-from-smile-combinedreport`, following the format of the `plr-module-forked-from-pupil-plr-screener` record
  - State upstream `SMILE-CombinedReport` with changes landing upstream first, the copied directories, the excluded paths, the removed or adapted files (`router.js`, `main.js`, `vendorLoader.js`, `picker.js`, `loader.js`, `integrity.js` UI, `csv.js`, `fonts.css`, `config.js`, `toast.js`) and the case ID normalization rule
  - _Requirements: 9.1, 9.2, 9.3_

- [x] 9. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Property 11 (URLs resolve under both base paths) is verified by the build inspection in task 7, not by a property test
- The design keeps `data/sources` `csvUpload` case for config compatibility; it is unreachable without the removed upload UI
- Each task references specific requirements for traceability

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "2.2", "2.3", "2.4", "3.1", "6.1"] },
    { "id": 2, "tasks": ["3.2"] },
    { "id": 3, "tasks": ["3.3"] },
    { "id": 4, "tasks": ["4.1"] },
    { "id": 5, "tasks": ["5"] },
    { "id": 6, "tasks": ["6.2", "6.3", "6.4", "6.5", "6.6", "6.7", "6.8", "6.9"] },
    { "id": 7, "tasks": ["7"] },
    { "id": 8, "tasks": ["8"] },
    { "id": 9, "tasks": ["9"] }
  ]
}
```
