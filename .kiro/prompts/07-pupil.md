You are working in the GitHub repo rp-hpi-smile/smile-wrapper (Vue 3 + Vite + Pinia + vue-router), deployed to https://rp-hpi-smile.github.io/smile-wrapper/. The app runs on an iPad in landscape. An operator completes Intake, then runs the modules from the side menu in src/views/HubView.vue: Face (src/modules/smilefa, plain JS), Speech (src/modules/speech, plain JS), Pupil (src/modules/plr, plain JS), Pronator Drift (src/modules/pronator, React 19 + TypeScript) and the combined report (src/modules/summary).
Follow the TRON design guide in src/modules/pronator/Instructions_for_Kiro_TRON_Design_for_all_SMILE_Apps.txt and, once it exists, the shared tokens in src/styles/smile-tokens.css.

TASK: Pupil module (src/modules/plr, mounted by src/views/modules/PlrView.vue). Layout, flow and demo-mode display.

CHANGES

1. Device check: when capabilities.js reports that the light cannot be controlled (demo mode, e.g. iPad), open on one card: title "Pupil test not available on this device", text "This test needs a device that can switch on its camera light, such as an Android phone. You can skip it now.", primary button "Skip Pupil test", secondary button "Run demo". Skip marks the module as not done (status "not_done", reason "no_light_control") in the data handed to the combined report and returns to the hub.
2. Subject details: when the wrapper session provides name, age and gender, hide the Subject details form and show a read-only summary chip with a "Change" link.
3. Eye capture layout: the camera view fills the full available height of the content area, with the target circle centred. Move Stop below the video as a full-width secondary button.
4. Status: replace the "why not ready" line with one large status line (20 px or more) above the video, showing only the single next action from the existing checks, e.g. "Move closer - bring your right eye into the circle", "Hold still", "Open your eye wider". Keep the check chips as a small row below the video.
5. Demo results: in demo mode, show a card "Demo complete - no measurement taken" and put the existing tables and charts behind a "Show details" toggle. Real (non-demo) results keep today's layout, restyled with the shared components.

DO NOT CHANGE

- Measurements, face/pose/audio/pupil processing, scoring formulas, thresholds and interpretation logic.
- Data written to Google Sheets and to JSON/CSV/PDF exports (column names, order and values).
- Element IDs, data-testid values, route names and existing Pinia store fields.
- Any screen or module not named in this prompt.
- Exception: step 1 adds the not_done status and reason; add them as new fields at the end of exports and Google Sheets rows.

ACCEPTANCE

- On iPad, Pupil opens on the skip card; Skip returns to the hub and the combined report shows "Pupil - Not done".
- On a device with light control, the test runs as today with a full-height eye view and one large status line.
- Demo mode shows "Demo complete - no measurement taken" with details hidden by default.
- No page scroll on Pupil screens at 1080x810, 1133x744, 1180x820 and 1366x1024 (landscape).
- npx vitest run shows no new failures; npm run build succeeds.
