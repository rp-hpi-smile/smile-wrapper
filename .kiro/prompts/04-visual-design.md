You are working in the GitHub repo rp-hpi-smile/smile-wrapper (Vue 3 + Vite + Pinia + vue-router), deployed to https://rp-hpi-smile.github.io/smile-wrapper/. The app runs on an iPad in landscape. An operator completes Intake, then runs the modules from the side menu in src/views/HubView.vue: Face (src/modules/smilefa, plain JS), Speech (src/modules/speech, plain JS), Pupil (src/modules/plr, plain JS), Pronator Drift (src/modules/pronator, React 19 + TypeScript) and the combined report (src/modules/summary).
Follow the TRON design guide in src/modules/pronator/Instructions_for_Kiro_TRON_Design_for_all_SMILE_Apps.txt and, once it exists, the shared tokens in src/styles/smile-tokens.css.

TASK: Shared design system so the wrapper and all five modules share one look and feel - the same fonts, colours, components and layout. Styling only.

CURRENT STATE
Six token sets: src/modules/summary/css/tokens.css (--cyan), src/modules/plr/styles.css (--accent), src/modules/speech/src/styles/tokens.css (--cyan), src/modules/pronator/src/index.css (--color-accent-cyan), src/modules/smilefa/css/app.css (--cyan) and src/views/IntakeView.vue (--cyan). Heading fonts are set through --font-display, --font-head, --font-family, --display and literal 'Orbitron'. Module styles leak into the hub side menu.

CHANGES

1. Create src/styles/smile-tokens.css and load it once in the wrapper and in every module entry (index.html or main entry). Tokens:
   Colours: --smile-bg #050810; --smile-surface #0d1526; --smile-surface-2 #111d35; --smile-line rgba(0,229,255,0.18); --smile-cyan #00e5ff; --smile-orange #ff6b00; --smile-green #00e676; --smile-amber #ffcc00; --smile-red #ff3333; --smile-text #e8eaf0; --smile-muted #8a9ab8.
   Fonts: --smile-display "Orbitron", "Exo 2", sans-serif; --smile-body "Exo 2", system-ui, sans-serif; --smile-mono ui-monospace, "SF Mono", Menlo, Consolas, monospace.
   Type scale: 12, 14, 16, 20, 24, 32, 48 px. Spacing: 4, 8, 12, 16, 24, 32 px. Radius 8 px; cut corner 10 px.
2. In each module's existing token file, map old names to the new tokens (e.g. --accent: var(--smile-cyan); --font-head: var(--smile-display)) so module code keeps working. Replace hard-coded copies of these colours and fonts with the tokens. Self-host Orbitron and Exo 2 (woff2) so they load offline.
3. Shared components with identical class names and look in every module: Vue components for the wrapper and the plain-JS modules (or CSS classes plus a small render helper), React equivalents for Pronator:

- .smile-header: SMILE mark, module name, four step chips Details / Setup / Test / Result; 56 px tall. Replace the current headers in Face, Speech, Pupil ("PLR SCREENER"), Pronator (PdHeader) and the report.
- .smile-btn--primary (orange fill, cut corners), --secondary (cyan outline), --danger (red outline); min-height 48 px; one disabled style (grey fill, grey text, no glow).
- .smile-card (surface, 1 px line, one cut corner, 16 px padding); .smile-chip--ok/--caution/--flag/--info/--na.
- .smile-camera-stage with cyan corner brackets and slots: top-right timer, top status line, bottom instruction bar.
- .smile-notice: one slim line with a muted amber outline and a "More" link that expands the existing disclaimer text. Use it once per module in place of the red disclaimer banners. Keep the Call 995 button red.
- Thin cyan line icons (inline SVG) replacing emoji in the side menu and elsewhere.

4. Side menu: scope every module stylesheet (prefix with the module root class or wrap in :where(.smile-module-<name>)) so nothing reaches HubView. Draw the module list as a progress rail with ticks for completed modules.
5. Minimum sizes: participant-facing text 16 px, instructions 20 px, body 14 px, operator labels 12 px. Muted text uses --smile-muted (contrast at least 4.5:1).
6. Landing (LandingView.vue): add a large primary Start button beside the SMILE wordmark; keep "Start scan" as secondary hint text.
7. Update Instructions_for_Kiro_TRON_Design_for_all_SMILE_Apps.txt to point to smile-tokens.css and the shared components.

DO NOT CHANGE

- Measurements, face/pose/audio/pupil processing, scoring formulas, thresholds and interpretation logic.
- Data written to Google Sheets and to JSON/CSV/PDF exports (column names, order and values).
- Element IDs, data-testid values, route names and existing Pinia store fields.
- Any screen or module not named in this prompt.
- Wording of results, instructions and disclaimers (only their styling and placement).

ACCEPTANCE

- grep for #00e5ff, #ff6b00 and 'Orbitron' finds them only in smile-tokens.css and the font files.
- Every module shows the same header, buttons, cards, chips and notice; the side menu looks identical in every module.
- No computed font size below 12 px on any screen; red appears only on Call 995 and flagged results.
- No page scroll at 1080x810, 1133x744, 1180x820 and 1366x1024 (landscape).
- npx vitest run shows no new failures (snapshot updates for styling only); npm run build succeeds.
