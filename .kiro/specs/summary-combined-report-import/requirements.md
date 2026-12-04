# Requirements Document

## Introduction

This feature replaces the placeholder `src/views/SummaryView.vue` with the case report from the sibling repository `SMILE-CombinedReport` (`c:\Users\james_ng2\Repositories\SMILE-CombinedReport`). The Combined Report is a vanilla-JS single-page app that loads FA, Speech, PLR and Pronator Drift results from the existing data sources and renders per-case panels and a PDF export.

The wrapper forks the Combined Report into `src/modules/summary`, following the pattern used for `src/modules/plr`, `src/modules/pronator` and `src/modules/smilefa`. The wrapper keeps the original data sources and copies `js/data` and `config` unchanged. `SummaryView` passes `participant_id` from the session store to the module, and the module selects that case directly. The module's hash router is not used and the wrapper URL hash is left unchanged.

In scope: the case panels and the PDF export. Out of scope: the filter bar, top bar, case picker, CSV menu, Integrity view, footer and auto-refresh.

### File and directory copy analysis

Source root: `SMILE-CombinedReport`. Destination root: `src/modules/summary`.

| Source                                                                                                        | Action         | Reason                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `js/` except `router.js`                                                                                      | Copy           | Application code. `router.js` is replaced by direct case selection.                                                                                                                                                                                                                                       |
| `config/`                                                                                                     | Copy           | JSON configuration read by `js/config.js` (`app.config.json`, `aliases.json`, `references.json`, `sources.json`, `status-rules.json`, `talking-points.json`, plus the reference files `fa-metrics.json`, `fa-thresholds.json`, `pd-norms.json`, `plr-context.json`, `sp-reference.json`, `sp-slur.json`). |
| `css/`                                                                                                        | Copy           | `app.css`, `fonts.css`, `print.css`, `tokens.css`. `app.css` is loaded through `?inline` and `attachViewStyles`. `print.css` is copied but not attached, because it styles upstream's `print.html` and overrides the dashboard's body colours.                                                            |
| `vendor/`                                                                                                     | Copy           | `chart.umd.js`, `chartjs-plugin-annotation.min.js`, `jspdf.umd.min.js`, `jspdf.plugin.autotable.min.js`, `papaparse.min.js`, `fonts/`.                                                                                                                                                                    |
| `js/vendorLoader.js`                                                                                          | Copy and adapt | Loads vendor scripts at runtime. Needs a Vite-compatible loading approach.                                                                                                                                                                                                                                |
| `docs/`, `tests/`, `tests.html`, `tools/`, `phase0-patches/`, `apps-script/`                                  | Exclude        | Not needed at runtime.                                                                                                                                                                                                                                                                                    |
| `*.md` (`README.md`, `CHANGELOG.md`, `KIRO_PROMPT.md`, `SMILE-CombinedReport_SPEC.md`, `TECHNICAL_MANUAL.md`) | Exclude        | Documentation stays in the upstream repository.                                                                                                                                                                                                                                                           |
| `index.html`, `print.html`, `.nojekyll`, `.git`                                                               | Exclude        | The Vue app supplies the host page.                                                                                                                                                                                                                                                                       |

### Open items to resolve in design

1. `js/ui/picker.js` exports `createPicker` and `createFilters`. Determine whether other copied code imports shared helpers from this file before dropping it.
2. `js/ui/loader.js` exports `renderLoader` and `renderUpload`. Decide whether any part is needed once the CSV-upload source UI is removed.
3. `js/ui/integrity.js` and `js/data/integrity.js`. The Integrity view is dropped, but `js/data/integrity.js` is part of the copied `js/data`. Confirm whether the pipeline or the PDF export depends on it.
4. `config/app.config.json` and `js/config.js` resolve JSON files by relative URL. Determine how base URLs resolve under Vite and the wrapper `base` setting.
5. `js/vendorLoader.js` loads scripts and fonts by URL. Determine how to serve the vendor files under Vite (static assets, imports, or dynamic script injection).

## Glossary

- **Wrapper**: The `smile-wrapper` Vue 3 and Vite application in this repository.
- **Summary_Module**: The forked code at `src/modules/summary`, derived from `SMILE-CombinedReport`.
- **Combined_Report**: The upstream repository `SMILE-CombinedReport`, from which the Summary_Module is forked.
- **Summary_View**: The Vue component `src/views/SummaryView.vue` that hosts the Summary_Module.
- **Session_Store**: The Pinia store `src/stores/session.js`, which holds `participant_id` and the other session fields.
- **Participant_ID**: The value of `participant_id` in the Session_Store.
- **Case**: One participant record in the Summary_Module dataset, identified by a case ID of the form `NAME - DDMMYYYY`.
- **Case_Panels**: The identity block, status strip, and the FA, Speech, PLR and Pronator Drift panels rendered for a Case.
- **Mount_Element**: The DOM element supplied by the Summary_View to `init`.
- **Data_Sources**: The loaders under `js/data/sources` (Apps Script, GViz, RDS API and related files), kept as in the Combined_Report.
- **Hub_Router**: The Vue Router configuration of the Wrapper.
- **Module_Router**: The Combined_Report file `js/router.js`, which is not copied.
- **View_Styles_Utility**: The function `attachViewStyles` in `src/utils/viewStyles.js`.
- **PDF_Export**: The `js/export/pdf` code that builds the per-case PDF report.
- **Fork_Record**: A memory entry that records the upstream repository, file mapping and sync notes for a forked module.

## Requirements

### Requirement 1: Module file scope

**User Story:** As a developer, I want the Combined Report code copied into the Wrapper with a defined file scope, so that the Summary_Module contains only what the Wrapper needs.

#### Acceptance Criteria

1. THE Summary_Module SHALL contain the Combined_Report `js` directory without `router.js`, the `config` directory, the `css` directory, the `vendor` directory and `js/vendorLoader.js`.
2. THE Summary_Module SHALL exclude the Combined_Report `docs`, `tests`, `tools`, `phase0-patches` and `apps-script` directories, `tests.html`, `index.html`, `print.html` and all Markdown files.
3. THE Summary_Module SHALL keep the `js/data` directory and the `config` directory with the same file contents as the Combined_Report.
4. THE Summary_Module SHALL keep the Data_Sources unchanged from the Combined_Report.
5. THE Summary_Module SHALL reside under `src/modules/summary`.

### Requirement 2: Participant case selection

**User Story:** As a clinician, I want the Summary page to show the report for the participant I just assessed, so that I do not need to search for the case.

#### Acceptance Criteria

1. WHEN the Summary_View is mounted, THE Summary_View SHALL read the Participant_ID from the Session_Store and pass the Participant_ID to the Summary_Module `init` function.
2. WHEN the Summary_Module receives a Participant_ID, THE Summary_Module SHALL select the matching Case directly without using the Module_Router.
3. WHEN the Participant_ID has the form `NAME-DDMMYYYY` (for example `YU XI-04112026`), THE Summary_Module SHALL normalize the Participant_ID to the case ID form `NAME - DDMMYYYY` (for example `YU XI - 04112026`) before matching.
4. WHEN the matching Case is selected, THE Summary_Module SHALL render the Case_Panels for that Case in the Mount_Element.
5. IF no Case matches the normalized Participant_ID, THEN THE Summary_Module SHALL display a message in the Mount_Element that states no report was found for that Participant_ID.
6. IF the Session_Store holds no Participant_ID, THEN THE Summary_View SHALL display a message that states a participant must be registered before a report can be shown.
7. IF the Data_Sources fail to load, THEN THE Summary_Module SHALL display an error message in the Mount_Element that includes the failure reason.

### Requirement 3: Mount lifecycle

**User Story:** As a developer, I want the Summary_Module to mount and unmount like the existing modules, so that the Summary_View behaves consistently with the other module views.

#### Acceptance Criteria

1. THE Summary_Module SHALL export an `init(mountEl, { participantId })` function that renders into the supplied Mount_Element.
2. THE Summary_Module SHALL export a `destroy()` function that removes the rendered DOM, destroys all Chart.js charts, and removes all event listeners and timers the Summary_Module registered.
3. THE Summary_Module SHALL render only inside the Mount_Element and SHALL leave `document.body` and `document.head` unmodified by the module code.
4. WHEN the Summary_View is unmounted, THE Summary_View SHALL call `destroy()`.
5. IF the Summary_View is unmounted before the Summary_Module finishes loading, THEN THE Summary_View SHALL skip calling `init`.
6. THE Summary_View SHALL import the Summary_Module through a dynamic `import()` in the same manner as `src/views/modules/PlrView.vue`.
7. WHEN `init` is called a second time after `destroy()`, THE Summary_Module SHALL render a fresh report with no state retained from the previous call.

### Requirement 4: Scoped styles

**User Story:** As a developer, I want the module's CSS scoped to the Summary page, so that the report styles do not alter the rest of the Wrapper.

#### Acceptance Criteria

1. THE Summary_View SHALL import each Summary_Module CSS file with the `?inline` suffix.
2. WHEN the Summary_View is set up, THE Summary_View SHALL attach the Summary_Module CSS through the View_Styles_Utility.
3. WHEN the Summary_View is unmounted, THE Summary_View SHALL detach the Summary_Module CSS.
4. WHILE the Summary_View is not mounted, THE Wrapper SHALL apply no Summary_Module CSS rules to any page.

### Requirement 5: Case panels

**User Story:** As a clinician, I want the full set of Case panels, so that I can review each assessment result for the participant.

#### Acceptance Criteria

1. WHEN a Case is selected, THE Summary_Module SHALL render the identity block, the status strip, the FA panel, the Speech panel, the PLR panel and the Pronator Drift panel.
2. WHEN a Case lacks data for a panel, THE Summary_Module SHALL render that panel with the same missing-data presentation as the Combined_Report.
3. THE Summary_Module SHALL render each chart with the vendored Chart.js and its annotation plugin.

### Requirement 6: PDF export

**User Story:** As a clinician, I want to export the report as a PDF, so that I can file or share the participant's results.

#### Acceptance Criteria

1. THE Summary_Module SHALL provide a PDF export control within the Mount_Element.
2. WHEN the PDF export control is activated, THE Summary_Module SHALL generate the PDF with the PDF_Export code for the selected Case and download it.
3. WHEN the PDF export control is activated, THE Summary_Module SHALL load jsPDF, jsPDF AutoTable and the report fonts from the vendored files.
4. IF PDF generation fails, THEN THE Summary_Module SHALL display an error message that includes the failure reason.

### Requirement 7: Removed features

**User Story:** As a product owner, I want the unneeded Combined Report features removed, so that the Summary page stays focused on the participant's report.

#### Acceptance Criteria

1. THE Summary_Module SHALL omit the filter bar, the top bar, the case picker, the CSV menu, the Integrity view, the footer and the auto-refresh timer.
2. THE Summary_Module SHALL contain no import of `js/router.js`.
3. WHEN the Summary_View is displayed, THE Wrapper SHALL leave the URL hash unchanged by the Summary_Module.
4. THE Summary_Module SHALL register no `hashchange` listener.

### Requirement 8: Open item resolution

**User Story:** As a developer, I want the open items resolved, so that the forked module builds and runs under Vite without dead code.

#### Acceptance Criteria

1. WHEN code retained in the Summary_Module imports a symbol from `js/ui/picker.js`, THE Summary_Module SHALL retain only the exported symbols that the retained code imports and SHALL remove the picker and filter UI code.
2. WHEN no retained code imports `js/ui/loader.js` or `js/ui/integrity.js`, THE Summary_Module SHALL omit those files.
3. WHEN retained code imports `js/data/integrity.js`, THE Summary_Module SHALL keep `js/data/integrity.js` unchanged.
4. THE Summary_Module SHALL resolve every `config` JSON file URL correctly under the Vite base path used for development and for the production build.
5. THE Summary_Module SHALL load every vendor script and font from a URL that resolves under the Vite base path used for development and for the production build.
6. WHEN `npm run build` is run, THE Wrapper SHALL complete the build with no errors that originate in `src/modules/summary`.
7. WHEN the repository linters are run, THE Wrapper SHALL report no new errors for `src/views/SummaryView.vue`.

### Requirement 9: Fork record

**User Story:** As a maintainer, I want the fork recorded like the other modules, so that future syncs with the upstream repository are straightforward.

#### Acceptance Criteria

1. WHEN the Summary_Module is added, THE Wrapper maintainers SHALL create a Fork_Record titled `summary-module-forked-from-smile-combinedreport`.
2. THE Fork_Record SHALL name `SMILE-CombinedReport` as the upstream repository and state that changes land upstream first.
3. THE Fork_Record SHALL list the copied directories, the excluded paths, the files removed or adapted (`router.js`, `main.js`, `vendorLoader.js`, `picker.js`, `loader.js`, `integrity.js`) and the case ID normalization rule.
