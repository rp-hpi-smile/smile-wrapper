# Design Document

## Overview

The Summary_Module is a fork of `SMILE-CombinedReport` living at `src/modules/summary`, mounted by `src/views/SummaryView.vue` using the same dynamic-`import()` + mount-element + `?inline`-CSS pattern already used by `src/views/modules/PlrView.vue`. The module is trimmed to case-rendering and PDF export: the router, picker, filter bar, top bar, CSV menu, Integrity view and auto-refresh timer are removed. Case selection is driven directly by `participantId`, normalized to the Combined Report's case ID form and matched against `dataset.cases`.

The two structural problems to solve are:

1. **Config and vendor URLs.** The upstream code resolves `config/*.json` and `vendor/*` through browser-relative URLs (`new URL(path, location.href)` or `<script src="vendor/...">`). Vite does not serve `src/modules/summary/config` or `.../vendor` at those relative paths once the file is bundled, so both must be re-pointed at Vite-resolvable URLs.
2. **File trimming without dead imports.** `js/ui/picker.js`, `js/ui/loader.js` and `js/ui/integrity.js` are only imported from `js/main.js`, which is replaced. `js/data/integrity.js` (a different, non-UI file) is imported by `js/data/pipeline.js`, which is retained, so it must stay.

## Architecture

```
src/views/SummaryView.vue
  ├─ reads participant_id from useSessionStore()
  ├─ dynamic import('@/modules/summary/app/main.js')
  ├─ attachViewStyles([...css], 'summary')   // app.css (fonts @import removed), fontFacesCss; print.css is not attached
  └─ main.init(mountEl, { participantId }) / main.destroy()

src/modules/summary/
  ├─ app/main.js          (new entry, replaces js/main.js + js/router.js)
  ├─ config.js             (adapted: baseUrl resolution for Vite)
  ├─ state.js              (unchanged)
  ├─ data/                 (unchanged, incl. integrity.js, sources/*)
  ├─ interpret/            (unchanged)
  ├─ charts/               (unchanged)
  ├─ util/                 (unchanged)
  ├─ ui/
  │   ├─ identity.js, statusStrip.js, panelCommon.js,
  │   │   panelFA.js, panelSP.js, panelPLR.js, panelPD.js   (unchanged)
  │   ├─ toast.js             (adapted: toast host appended under mountEl, not document.body)
  │   ├─ picker.js           (removed, Requirement 8.1)
  │   ├─ loader.js           (removed, Requirement 8.2)
  │   └─ integrity.js        (removed, Requirement 8.2 — not js/data/integrity.js)
  ├─ export/
  │   └─ pdf/**              (unchanged, incl. pdf/report.js, pdf/charts.js, pdf/fonts.js;
  │                            csv.js is deleted — only used by ui/integrity.js and the dropped CSV menu)
  ├─ config/                 (copied unchanged: app.config.json, aliases.json, references.json,
  │                            sources.json, status-rules.json, talking-points.json, reference/*.json)
  ├─ css/                    (copied unchanged: app.css (one line removed), print.css, tokens.css;
  │                            fonts.css is deleted — replaced by app/fontFaces.js;
  │                            print.css is kept for upstream parity but not attached, because it
  │                            styles upstream's print.html and its unscoped body rule (white
  │                            background, #111 text) hides text on the dark dashboard)
  └─ vendor/                 (copied unchanged: chart.umd.js, chartjs-plugin-annotation.min.js,
                               jspdf.umd.min.js, jspdf.plugin.autotable.min.js, papaparse.min.js,
                               fonts/*.woff2; papaparse.min.js is retained because the default gviz
                               source reads window.Papa via data/sources/csvParse.js)
```

`js/export/csv.js` and `css/fonts.css` are deleted during the copy-and-trim step (Task 1), along with `ui/picker.js`, `ui/loader.js` and `ui/integrity.js`. None of the retained code imports them once the CSV menu and the removed UI files are gone — confirmed: only `js/ui/integrity.js` imports `../export/csv.js`, and `css/fonts.css` is replaced at fork time by `app/fontFaces.js` (see Vendor Loading Under Vite below).

## Components and Interfaces

### `app/main.js` (new)

Replaces `js/main.js` and removes the `js/router.js` import. Responsibilities:

- `export async function init(mountEl, { participantId })`
  - Builds `C` via `loadConfig(...)` (adapted, see Config Loading below).
  - Calls `setTimeZone(C.app.timezone, C.app.assumedOffsetMinutes)`.
  - Loads vendor libraries via the adapted vendor loader (see Vendor Loading below) before building any chart or using jsPDF.
  - Creates the data source via `createSource(mode, C.app, C.sources, [])` (mode read from `C.app.dataSource.mode`; the `?source=` query-string override and `csvUpload`/`fixtures` paths are dropped along with the picker/loader UI — Requirement 7.1's "CSV menu" removal and the removed `renderUpload` already drop the only `csvUpload` entry point).
  - Calls `src.fetchAll(() => {})` (no loader UI; a no-op progress callback) and `buildDataset(raw, {...})`, matching `js/main.js`'s existing pipeline call.
  - On data-source failure, renders an error message in `mountEl` listing the failure reason (Requirement 2.7), mirroring `js/main.js`'s `catch` branch.
  - Normalizes `participantId` (see Case Matching below) and looks up the case in `dataset.cases`.
  - If no case matches, renders the "no report found" message (Requirement 2.5).
  - If a case matches, renders identity + status strip + four panels into `mountEl` (Requirement 5.1), reusing `renderIdentity`, `renderStrip`, `renderFA`, `renderSP`, `renderPLR`, `renderPD` unchanged.
  - Renders a PDF export button bound to an adapted `exportPdf()` (see PDF Export below).
  - Places the PDF button in a fixed action bar at the bottom of the screen, rendered inside `mountEl`, with a "New Participant" button to its right. `init` takes an optional `onNewParticipant` callback; the button is rendered only when one is given. `SummaryView.vue` passes a callback that routes to `intake` and then calls the session store's `reset()`, so there is no page reload. Routing first lets the view unmount and `destroy()` run before the store is cleared. The "no report found" and error states show the same bar with only "New Participant". A spacer after the report reserves the bar's height, and the toast host sits above the bar.
  - Tracks every chart via the existing `track()`/`destroyCharts()` in `ui/panelCommon.js` (unchanged) so `destroy()` can dispose them.
  - Tracks any `document.addEventListener` calls it adds itself (none are needed once the picker's global click listener and the router's `hashchange` listener are dropped) so `destroy()` has nothing extra to remove.

- `export function destroy()`
  - Calls `destroyCharts()`.
  - Removes any `<script>` tags `ensureVendors()` added to its module-owned container, and removes that container.
  - Removes the toast host element `init` created under `mountEl` (`toast.js` is adapted to append its host there instead of `document.body` — see Error Handling below).
  - Removes all DOM nodes `init` appended to `mountEl` (`mountEl.replaceChildren()`), satisfying Requirement 3.2/3.3.
  - Resets module-level references (the mount element, the toast host, the tracked script tags) to `null`/empty so a later `init` starts clean, satisfying Requirement 3.7.

### `config.js` (adapted)

Same `loadConfig(baseUrl)` signature and `FILES` map as upstream, but `baseUrl` is produced differently under Vite (see Config Loading).

### `vendorLoader.js` → replaced by a Vite-aware loader module

Upstream `vendorLoader.js` is a non-module classic script that mutates `window.__vendorReady`. It cannot be imported as-is into a Vite ES module graph as a side-effecting global. It is adapted into `app/vendorLoad.js`, an ES module exporting `async function ensureVendors()` that performs the same local-then-CDN fallback using URLs produced from `?url` imports (see Vendor Loading).

## Data Models

No new data model is introduced; `dataset`, `CombinedCase`, `state` and config bundle shapes are unchanged from `SMILE-CombinedReport`. The only new shape is the `init` options object:

```
InitOptions = { participantId: string }
```

## Config Loading Under Vite

**Open item 4 resolved.** `js/config.js`'s `loadConfig(baseUrl)` builds each URL with `new URL(relativePath, baseUrl)` and `fetch`s it. Upstream `main.js` passes `new URL('./', location.href)`, i.e. the page's own folder, because `index.html`, `js/`, and `config/` are siblings on the same static server.

Under Vite, `src/modules/summary/config/*.json` are source-tree files, not already-served static assets. Two Vite-idiomatic options were considered:

| Option                                 | Mechanism                                                                            | Trade-off                                                                                                                                                    |
| -------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A. Static copy to `public/`            | Copy `config/` into `public/summary-config/`                                         | Works with plain `fetch`, matches upstream's runtime-fetch behavior, but duplicates files outside `src/modules/summary` and loses co-location with the fork. |
| B. `import.meta.url` + `?url` per file | `new URL('../config/app.config.json?url', import.meta.url)` for each of the 12 files | Keeps files under `src/modules/summary/config`, Vite fingerprints and bundles them as assets automatically for both dev and build, no `public/` duplication. |

**Decision: Option B.** `config.js`'s `FILES` map is unchanged; `loadConfig` is adapted to resolve each path through a small static import map instead of runtime URL-joining, because Vite's `?url` suffix requires a statically analyzable import per file (dynamic `new URL(path, baseUrl)` with a runtime-computed `path` is not asset-resolved by Vite):

```js
// src/modules/summary/config.js (adapted)
import appUrl from './config/app.config.json?url'
import sourcesUrl from './config/sources.json?url'
import aliasesUrl from './config/aliases.json?url'
import rulesUrl from './config/status-rules.json?url'
import tpUrl from './config/talking-points.json?url'
import refsUrl from './config/references.json?url'
import faRefUrl from './config/reference/fa-metrics.json?url'
import faThrUrl from './config/reference/fa-thresholds.json?url'
import spRefUrl from './config/reference/sp-reference.json?url'
import slurUrl from './config/reference/sp-slur.json?url'
import plrCtxUrl from './config/reference/plr-context.json?url'
import pdNormsUrl from './config/reference/pd-norms.json?url'

const FILES = {
  app: appUrl,
  sources: sourcesUrl,
  aliases: aliasesUrl,
  rules: rulesUrl,
  tp: tpUrl,
  refs: refsUrl,
  faRef: faRefUrl,
  faThr: faThrUrl,
  spRef: spRefUrl,
  slur: slurUrl,
  plrCtx: plrCtxUrl,
  pdNorms: pdNormsUrl,
}

// getJSON(url) unchanged (fetch with retry)

export async function loadConfig() {
  const out = {}
  await Promise.all(
    Object.entries(FILES).map(async ([k, url]) => {
      out[k] = await getJSON(url)
    }),
  )
  out.aliases = out.aliases.aliases || {}
  return out
}
```

`?url` resolves correctly in both `vite dev` (served from the dev server root, honoring the configured `base`) and `vite build` (fingerprinted file emitted under `assets/`, URL rewritten to include the production `base`, e.g. `/smile-wrapper/assets/app.config-xxxx.json`), satisfying Requirement 8.4 for both environments without depending on `location.href` or the module's own file position at runtime. `main.js`'s call site drops the `baseUrl` argument: `await loadConfig()`.

## Vendor Loading Under Vite

**Open item 5 resolved.** Upstream `vendorLoader.js` appends `<script>` tags to `document.head` with `src` values of `vendor/chart.umd.js` etc. (classic scripts that set `window.Chart`, `window.jspdf`, `window.Papa`), with a jsDelivr+SRI fallback. `css/fonts.css` loads `../vendor/fonts/*.woff2` via `@font-face url(...)`.

Design:

- **Vendor scripts**: import each vendor file with Vite's `?url` suffix to get a fingerprinted, base-aware URL, then inject `<script>` tags exactly as upstream does, but append them to a module-owned container created inside `mountEl` instead of `document.head` or `document.body`, satisfying Requirement 3.3 ("leave `document.head`/`document.body` unmodified"). Classic UMD scripts still set `window.Chart` / `window.jspdf` regardless of where the `<script>` tag lives in the document, since they attach to the global object, not to their parent node.

  ```js
  // src/modules/summary/app/vendorLoad.js
  import papaUrl from '../vendor/papaparse.min.js?url'
  import chartUrl from '../vendor/chart.umd.js?url'
  import annotationUrl from '../vendor/chartjs-plugin-annotation.min.js?url'
  import jspdfUrl from '../vendor/jspdf.umd.min.js?url'
  import autotableUrl from '../vendor/jspdf.plugin.autotable.min.js?url'

  const LIBS = [
    { test: () => window.Papa, url: papaUrl },
    { test: () => window.Chart, url: chartUrl },
    {
      test: () => {
        try {
          return !!window.Chart?.registry.plugins.get('annotation')
        } catch {
          return false
        }
      },
      url: annotationUrl,
    },
    { test: () => window.jspdf, url: jspdfUrl },
    { test: () => window.jspdf?.jsPDF?.API?.autoTable, url: autotableUrl },
  ]

  let container = null // module-owned container, created inside mountEl by ensureVendors()
  const scriptTags = []

  function load(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = src
      s.onload = resolve
      s.onerror = () => reject(new Error(`failed ${src}`))
      container.appendChild(s)
      scriptTags.push(s)
    })
  }

  export async function ensureVendors(mountEl) {
    if (!container) {
      container = document.createElement('div')
      container.hidden = true
      mountEl.appendChild(container)
    }
    for (const lib of LIBS) {
      if (lib.test()) continue
      await load(lib.url)
      if (!lib.test()) throw new Error(`Library did not initialise: ${lib.url}`)
    }
  }

  export function teardownVendors() {
    scriptTags.splice(0).forEach((s) => s.remove())
    container?.remove()
    container = null
  }
  ```

  The CDN+SRI fallback from upstream is dropped: the wrapper always has the vendored files available as build-time assets, so the fallback path (designed for a static host where the file might be missing) has no failure mode to guard against here. `<script>` tags are appended to a module-owned container element created inside `mountEl`, leaving `document.body` and `document.head` untouched, satisfying Requirement 3.3. `destroy()` calls `teardownVendors()` to remove the tags and the container; the global `window.Chart`/`window.jspdf` assignments are left in place (removing a loaded UMD global is unsupported by the library and reloading is idempotent since `LIBS[].test()` short-circuits already-loaded libraries). `init` calls `ensureVendors(mountEl)` for all five vendor libraries up front, before building any chart or using jsPDF.

- **Vendor fonts**: `css/fonts.css`'s `url('../vendor/fonts/Orbitron-400.woff2')` is relative to the CSS file's own location when the CSS is served as a normal stylesheet link. The Summary_Module instead imports `css/*.css` with `?inline` (Requirement 4.1) and injects the text into a `<style>` tag (per `attachViewStyles`), which strips the file's original location context — relative `url()` values inside `?inline` CSS are **not** rewritten by Vite, because `?inline` returns the raw CSS source as a string for the importer to use however it likes.

  **Decision**: `css/fonts.css` is deleted (Task 1) and replaced by `app/fontFaces.js`, a tiny JS module that imports each font file with `?url` and exports a `fontFacesCss` string of `@font-face` rules built from those URLs, injected as a style string the same way `attachViewStyles` injects `app.css`:

  ```js
  // src/modules/summary/app/fontFaces.js
  import orbitron400 from '../vendor/fonts/Orbitron-400.woff2?url'
  import orbitron500 from '../vendor/fonts/Orbitron-500.woff2?url'
  import orbitron700 from '../vendor/fonts/Orbitron-700.woff2?url'
  import orbitron900 from '../vendor/fonts/Orbitron-900.woff2?url'
  import exo300 from '../vendor/fonts/Exo2-300.woff2?url'
  import exo400 from '../vendor/fonts/Exo2-400.woff2?url'
  import exo500 from '../vendor/fonts/Exo2-500.woff2?url'
  import exo600 from '../vendor/fonts/Exo2-600.woff2?url'
  import exo700 from '../vendor/fonts/Exo2-700.woff2?url'

  export const fontFacesCss = `
    @font-face{font-family:'Orbitron';font-style:normal;font-weight:400;font-display:swap;src:url('${orbitron400}') format('woff2');}
    @font-face{font-family:'Orbitron';font-style:normal;font-weight:500;font-display:swap;src:url('${orbitron500}') format('woff2');}
    @font-face{font-family:'Orbitron';font-style:normal;font-weight:700;font-display:swap;src:url('${orbitron700}') format('woff2');}
    @font-face{font-family:'Orbitron';font-style:normal;font-weight:900;font-display:swap;src:url('${orbitron900}') format('woff2');}
    @font-face{font-family:'Exo 2';font-style:normal;font-weight:300;font-display:swap;src:url('${exo300}') format('woff2');}
    @font-face{font-family:'Exo 2';font-style:normal;font-weight:400;font-display:swap;src:url('${exo400}') format('woff2');}
    @font-face{font-family:'Exo 2';font-style:normal;font-weight:500;font-display:swap;src:url('${exo500}') format('woff2');}
    @font-face{font-family:'Exo 2';font-style:normal;font-weight:600;font-display:swap;src:url('${exo600}') format('woff2');}
    @font-face{font-family:'Exo 2';font-style:normal;font-weight:700;font-display:swap;src:url('${exo700}') format('woff2');}
  `
  ```

  `css/app.css`'s `@import url('fonts.css')` line is removed during the fork (Task 1), since `fonts.css` no longer exists and an `@import` of a missing file would otherwise break the bundled CSS text. `SummaryView.vue` imports `css/app.css?inline` (without the font `@import`) and `fontFacesCss`, and attaches both strings through `attachViewStyles`. It does not attach `css/print.css`: that file is the stylesheet for upstream's `print.html`, which the fork drops, and its unscoped `body { background: #fff; color: #111 }` rule would override the dashboard's inherited text colour.

  This resolves Requirement 8.5 for both `vite dev` and `vite build`, since `?url` asset URLs are base-aware in both modes, identically to the config JSON resolution above.

## Case Matching

**Requirement 2.3.** Participant IDs arrive from `Session_Store` in the form `NAME-DDMMYYYY` (hyphen, no spaces around it). Case IDs in `dataset.cases[].combinedId` are of the form `NAME - DDMMYYYY` (spaces around the hyphen), per `js/router.js`'s own `caseHash`/`parseHash` round-trip pattern (`m[1].trim()} - ${m[2]}`). `app/main.js` reuses the same regex upstream uses for bookmark parsing:

```js
function normalizeCaseId(participantId) {
  const raw = String(participantId || '').trim()
  const m = /^(.*?)\s*-\s*(\d{8})$/.exec(raw)
  return m ? `${m[1].trim()} - ${m[2]}` : raw
}
```

`init` then does `dataset.cases.find(c => c.combinedId === normalizeCaseId(participantId))`.

## Error Handling

| Condition                                                             | Handling                                                                                                                                                                                                                                                                        | Requirement              |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| `Session_Store` has no `participant_id`                               | `SummaryView.vue` renders a "participant must be registered" message and does not call `init`                                                                                                                                                                                   | 2.6                      |
| Data source `fetchAll`/`buildDataset` throws                          | `init` renders an error message in `mountEl` including `e.message`                                                                                                                                                                                                              | 2.7                      |
| No case matches normalized ID                                         | `init` renders a "no report found for \<id\>" message in `mountEl`                                                                                                                                                                                                              | 2.5                      |
| Vendor script fails to load                                           | `ensureVendors()` rejects; `init` surfaces the failure the same way as a data-source failure (error message in `mountEl`) before attempting to render charts                                                                                                                    | 5.3, 2.7 (pattern reuse) |
| PDF generation throws                                                 | `exportPdf()` catches and renders an error message (via an in-module toast host appended under `mountEl`, not `document.body`) including `e.message`; the upstream print-view fallback (`window.open('print.html...')`) is dropped since `print.html` is excluded from the fork | 6.4                      |
| `toast()` (`ui/toast.js`) is still used by panels/other retained code | `toast.js`'s `document.getElementById('toasts') / document.body.appendChild` calls are adapted to look up/create the toast host inside `mountEl` instead of `document.body`, via a parameter or module-level mount reference set by `init`                                      | 3.3                      |

## Mount Lifecycle

Mirrors `PlrView.vue` exactly:

```vue
<script setup>
import { ref, onMounted, onBeforeUnmount, onUnmounted } from 'vue'
import appCss from '@/modules/summary/css/app.css?inline'
import { fontFacesCss } from '@/modules/summary/app/fontFaces.js'
import { attachViewStyles } from '@/utils/viewStyles.js'
import { useSessionStore } from '@/stores/session.js'
import { storeToRefs } from 'pinia'

const sessionStore = useSessionStore()
const { participant_id } = storeToRefs(sessionStore)

const detachStyles = attachViewStyles([appCss, fontFacesCss], 'summary')
onUnmounted(detachStyles)

const mount = ref(null)
let summary = null
let disposed = false

onMounted(async () => {
  if (!participant_id.value) return // Requirement 2.6; template shows the "register a participant" message
  summary = await import('@/modules/summary/app/main.js')
  if (disposed || !mount.value) return // Requirement 3.5
  summary.init(mount.value, { participantId: participant_id.value })
})

onBeforeUnmount(() => {
  disposed = true
  summary?.destroy()
})
</script>

<template>
  <div v-if="!participant_id" class="summary-missing">
    No participant is registered. Register a participant before a report can be shown.
  </div>
  <div v-else ref="mount" id="summary-app" class="summary-app"></div>
</template>
```

`fontFacesCss` (from `app/fontFaces.js`) has no runtime dependency, only static `?url` imports, so it can be imported eagerly by `SummaryView.vue` without triggering the heavier `app/main.js` chain.

Requirement 3.7 ("fresh report with no state retained") is satisfied because `state.js`'s module-level `state` object is re-assigned wholesale by `setState({...})` on each `init`, and `destroy()` does not need to reset it since the next `init` call overwrites `dataset`/`caseId`/`filters` through the normal `loadData` → `buildDataset` → `setState` flow; no filters/picker state exists anymore to leak between calls.

## Fork Record

Per Requirement 9, a memory titled `summary-module-forked-from-smile-combinedreport` is created when the module is added, recording:

- Upstream repository: `SMILE-CombinedReport` (`c:\Users\james_ng2\Repositories\SMILE-CombinedReport`); changes land upstream first.
- Copied unchanged: `js/data/**` (including `data/integrity.js`), `js/interpret/**`, `js/charts/**`, `js/util/**`, `js/ui/identity.js`, `js/ui/statusStrip.js`, `js/ui/panelCommon.js`, `js/ui/panelFA.js`, `js/ui/panelSP.js`, `js/ui/panelPLR.js`, `js/ui/panelPD.js`, `js/export/pdf/**`, `config/**`, `css/print.css`, `css/tokens.css`; `css/app.css` with its `@import url('fonts.css')` line removed.
- Removed: `js/router.js`, `js/ui/picker.js`, `js/ui/loader.js`, `js/ui/integrity.js`.
- Removed or adapted (per Task 8): `js/export/csv.js` (removed — dead once `ui/integrity.js` and the CSV menu are gone), `css/fonts.css` (removed — replaced by `app/fontFaces.js`), `js/config.js` (adapted — static `?url` imports instead of runtime `new URL(path, baseUrl)`), `js/ui/toast.js` (adapted — toast host appended under the mount element instead of `document.body`).
- Also adapted: `js/main.js` → `app/main.js` (router/picker/loader/CSV-menu/integrity/auto-refresh removed, participantId-driven case selection added), `js/vendorLoader.js` → `app/vendorLoad.js` (ES module, `?url` imports, CDN fallback dropped, script tags injected under a module-owned container inside the mount element instead of `document.head`).
- Case ID normalization rule: `NAME-DDMMYYYY` → `NAME - DDMMYYYY` via `^(.*?)\s*-\s*(\d{8})$`.

## Correctness Properties

_A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees._

### Property 1: Case ID normalization is idempotent and well-formed

For any string of the form `NAME-DDMMYYYY` or `NAME - DDMMYYYY` (where `NAME` contains no digits-only trailing group and `DDMMYYYY` is 8 digits), normalizing it produces a string of the exact form `NAME - DDMMYYYY`, and normalizing that result again produces the same string.

**Validates: Requirements 2.3**

### Property 2: Matching case selection

For any dataset of cases and any participant ID, if the normalized participant ID equals some case's `combinedId`, then `init` renders the Case_Panels (identity, status strip, FA, Speech, PLR, Pronator Drift) for that case and no "not found" message; otherwise `init` renders the "not found" message and no Case_Panels.

**Validates: Requirements 2.2, 2.4, 2.5**

### Property 3: Missing-participant message is shown without mounting the module

For any session state where `participant_id` is empty or absent, the Summary_View renders the "participant must be registered" message and does not call `init`.

**Validates: Requirements 2.6**

### Property 4: Data-source failure surfaces the failure reason

For any error thrown by the data source or pipeline build step, `init` renders an error message in the Mount_Element that includes that error's message text.

**Validates: Requirements 2.7**

### Property 5: Destroy leaves no module state or DOM behind

For any sequence of `init(mountEl, opts)` followed by `destroy()`, afterward `mountEl` has no child nodes added by the module, `document.body` and `document.head` are unchanged from their pre-`init` state, and no Chart.js instance created during `init` remains un-destroyed.

**Validates: Requirements 3.2, 3.3**

### Property 6: Re-init after destroy produces a fresh render with no stale state

For any two consecutive `init` → `destroy` → `init` cycles with different participant IDs, the second `init`'s rendered output reflects only the second participant ID's case (or its own not-found message), never any panel content, chart, or filter state left over from the first cycle.

**Validates: Requirements 3.7**

### Property 7: CSS is present only while the view is mounted

For any mount/unmount cycle of the Summary_View, module CSS rules (identified by `[data-view-style="summary"]`) are present in `document.head` while mounted and absent immediately after `onUnmounted` runs.

**Validates: Requirements 4.2, 4.3, 4.4**

### Property 8: Rendered panels match data presence

For any case where a given panel's source data is absent, the Summary_Module renders that panel using the same missing-data presentation the Combined_Report uses (no panel is silently omitted or throws).

**Validates: Requirements 5.2**

### Property 9: PDF export failure is reported, not silently swallowed

For any error thrown during PDF generation, the Summary_Module displays an error message that includes the failure's reason, and does not leave the export control permanently disabled.

**Validates: Requirements 6.4**

### Property 10: No hash navigation side effect

For any sequence of Summary_Module operations (case render, PDF export, error display), `location.hash` is unchanged before and after, and no `hashchange` listener is registered by the module.

**Validates: Requirements 7.3, 7.4**

### Property 11: Config and vendor URLs resolve under both base paths

For any configured Vite `base` value used in development or production build, every `config/*.json` URL and every `vendor/*` script/font URL produced by the module resolves to a reachable asset (HTTP 200) consistent with that `base`.

**Validates: Requirements 8.4, 8.5**

## Testing Strategy

**Unit tests** (example-based, Vitest + `@vue/test-utils` / jsdom):

- `normalizeCaseId` with the exact example from the requirements (`YU XI-04112026` → `YU XI - 04112026`) and a few boundary examples (already-canonical ID, name containing a hyphen).
- `SummaryView.vue` renders the "no participant" message when `participant_id` is empty, and does not call the dynamic import (mock `import()`).
- `init` renders the "not found" message for a non-matching ID against a small fixed dataset.
- `destroy()` leaves `mountEl.childNodes.length === 0` and calls `destroyCharts()` (spy).
- PDF export failure path renders the expected error text (mock `generateReport` to throw).
- Config loader resolves all 12 `FILES` entries to non-empty URL strings (smoke check that `?url` imports are wired).

**Property tests** (fast-check, ≥100 iterations each, pure-logic properties only — Properties 1, 2, 5, 6 lend themselves directly; Properties 3, 4, 7, 9, 10 are better suited to a handful of representative Vue Test Utils examples since they hinge on component lifecycle and DOM side effects rather than varying input data; Property 8 is tested with generated case fixtures missing 1–4 of the FA/SP/PLR/PD records; Property 11 is an integration/build check, not a property test — run `vite build` once and once with `BASE_PATH` set, then fetch each resolved URL):

- **Feature: summary-combined-report-import, Property 1**: generate random `NAME` strings (letters/spaces, no trailing `-DDDDDDDD` ambiguity) and random 8-digit dates, build both input forms, assert normalization output and idempotence.
- **Feature: summary-combined-report-import, Property 2**: generate a random list of synthetic `combinedId` values and a random participant ID that either matches one (after normalization) or matches none; assert the render outcome (panels vs. not-found) against membership, using a stub render pipeline so the property exercises only the matching/branching logic.
- **Feature: summary-combined-report-import, Property 5 & 6**: model `init`/`destroy` as a reducer over a lightweight virtual DOM/state recorder; generate random sequences of `init(id)`, `destroy()` calls and assert the invariants (no leftover nodes, no leftover chart handles, output depends only on the latest `init`'s argument).
