You are working in the GitHub repo rp-hpi-smile/smile-wrapper (Vue 3 + Vite + Pinia + vue-router), deployed to https://rp-hpi-smile.github.io/smile-wrapper/. The app runs on an iPad in landscape. An operator completes Intake, then runs the modules from the side menu in src/views/HubView.vue: Face (src/modules/smilefa, plain JS), Speech (src/modules/speech, plain JS), Pupil (src/modules/plr, plain JS), Pronator Drift (src/modules/pronator, React 19 + TypeScript) and the combined report (src/modules/summary).
Follow the TRON design guide in src/modules/pronator/Instructions_for_Kiro_TRON_Design_for_all_SMILE_Apps.txt and, once it exists, the shared tokens in src/styles/smile-tokens.css.

TASK: Intake (src/views/IntakeView.vue) and Face (src/modules/smilefa, mounted by src/views/modules/SmileFaView.vue). Layout, messages and flow only.

CHANGES

Intake

1. Order the fields Full name, Age, then the rest. Add enterkeyhint="next" to each field (enterkeyhint="done" on the last) and inputmode="numeric" with pattern="[0-9]*" on Age.
2. When a field gets focus, keep it visible above the on-screen keyboard using window.visualViewport (scroll the form container, not the page). The page must not jump.

Face

3. Welcome: if Intake supplied a language and an operator ran Intake, skip the Start screen and go straight to setup in Assisted mode. Keep the Start screen reachable from a "Change" link.
4. Setup checks: under the camera, show one plain-language action for the first failing check, using the existing check results. Messages: Distance - "Move closer" / "Move back"; Head pose - "Look straight at the screen"; Lighting level - "More light on the face, please"; Lighting balance - "Light is stronger on one side - turn to face the light"; Frame rate - "Close other apps, then try again". Do not change the checks or thresholds.
5. Move "Offline: load a video file" behind a small operator menu (three-dot button) in the side panel.
6. Test pause: replace the small label in the instruction bar with a large overlay on the camera stage that names the check that actually caused the pause (face turned, face not found, lighting, distance) and the action, e.g. "Face turned away - look at the dot". When the check passes, show 3-2-1 and resume as the module does today.
7. Find why the first "Relax" step lasted about 12 s. If it waits for a check, show that check in the overlay from step 6. Report the cause in the pull request; do not shorten timings or change thresholds.
8. Result: show the SMILE-FAI score with its scale (e.g. "7 / 100"), one line explaining it ("Lower is more symmetrical"), and the healthy range drawn on the ring using the threshold values already in the config (read them, do not change them).

DO NOT CHANGE

- Measurements, face/pose/audio/pupil processing, scoring formulas, thresholds and interpretation logic.
- Data written to Google Sheets and to JSON/CSV/PDF exports (column names, order and values).
- Element IDs, data-testid values, route names and existing Pinia store fields.
- Any screen or module not named in this prompt.

ACCEPTANCE

- On iPad, typing in Intake never hides the active field and the Next key moves through the fields; Age opens a numeric keypad.
- With language set in Intake, Face opens directly on setup.
- Covering one side of the face with light shows the lighting-balance action under the camera.
- Turning the head during the test shows the large overlay with "Face turned away", then 3-2-1 and resume.
- No page scroll on Face screens at 1080x810, 1133x744, 1180x820 and 1366x1024 (landscape).
- The Face score and all values saved to Google Sheets are identical before and after for the same offline video.
- npx vitest run shows no new failures; npm run build succeeds.
