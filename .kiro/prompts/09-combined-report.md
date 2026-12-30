You are working in the GitHub repo rp-hpi-smile/smile-wrapper (Vue 3 + Vite + Pinia + vue-router), deployed to https://rp-hpi-smile.github.io/smile-wrapper/. The app runs on an iPad in landscape. An operator completes Intake, then runs the modules from the side menu in src/views/HubView.vue: Face (src/modules/smilefa, plain JS), Speech (src/modules/speech, plain JS), Pupil (src/modules/plr, plain JS), Pronator Drift (src/modules/pronator, React 19 + TypeScript) and the combined report (src/modules/summary).
Follow the TRON design guide in src/modules/pronator/Instructions_for_Kiro_TRON_Design_for_all_SMILE_Apps.txt and, once it exists, the shared tokens in src/styles/smile-tokens.css.

TASK: Combined report (src/modules/summary, shown by src/views/SummaryView.vue). Layout and display of module states.

CHANGES

1. Width: remove fixed widths and minimum widths so the report fits 1024-1366 px with no sideways scroll. The header wraps rather than truncating (the full test date must show). Module panels sit two per row from 1100 px and one per row below.
2. Headline cards: keep the four cards (Face, Arm, Speech, Pupil) at the top. Under each, add a one-line confidence note from the module's reported state: Speech scoreStatus "not_scored" -> grey chip "Not scored" and note "No transcription / language not validated"; Pupil status "not_done" -> grey chip "Not done" and note "Device cannot control light"; Pronator quality warning -> note "Low frame rate - repeat advised". Not-scored and not-done modules are never shown as red Flagged.
3. Detail: below the cards, show one summary line per module, and put each module's charts and tables behind an Expand button, matching the existing Face Expand behaviour. Use the shared card, chip and type sizes (body at least 14 px).
4. Actions: keep PDF and New Participant in the bottom bar. New Participant opens a confirm dialog: "Start a new participant? This clears the current session." with Cancel and Start new.
5. PDF export must still include every section fully expanded, as today.

DO NOT CHANGE

- Measurements, face/pose/audio/pupil processing, scoring formulas, thresholds and interpretation logic.
- Data written to Google Sheets and to JSON/CSV/PDF exports (column names, order and values).
- Element IDs, data-testid values, route names and existing Pinia store fields.
- Any screen or module not named in this prompt.

ACCEPTANCE

- No sideways scroll at 1080, 1133, 1180 and 1366 px wide; the full date and every panel are visible.
- A session with Speech not scored and Pupil skipped shows grey "Not scored" and "Not done" cards with their notes, and no red for those modules.
- The first screen shows the four cards and one line per module; Expand reveals each module's detail.
- New Participant asks for confirmation; Cancel keeps the session.
- The PDF export contains the same sections and values as before.
- npx vitest run shows no new failures; npm run build succeeds.
