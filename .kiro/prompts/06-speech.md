You are working in the GitHub repo rp-hpi-smile/smile-wrapper (Vue 3 + Vite + Pinia + vue-router), deployed to https://rp-hpi-smile.github.io/smile-wrapper/. The app runs on an iPad in landscape. An operator completes Intake, then runs the modules from the side menu in src/views/HubView.vue: Face (src/modules/smilefa, plain JS), Speech (src/modules/speech, plain JS), Pupil (src/modules/plr, plain JS), Pronator Drift (src/modules/pronator, React 19 + TypeScript) and the combined report (src/modules/summary).
Follow the TRON design guide in src/modules/pronator/Instructions_for_Kiro_TRON_Design_for_all_SMILE_Apps.txt and, once it exists, the shared tokens in src/styles/smile-tokens.css.

TASK: Speech module (src/modules/speech, screens in src/routes/, mounted by src/views/modules/SpeechView.vue). Layout, messages and result display.

CHANGES

1. Session setup: pre-fill participant code and language from the wrapper session (added in the App shell change). Show them read-only with a "Change" link. The participant code field must never be filled with a name.
2. Recogniser status: before showing "Live recogniser available", run a short check (start and stop the recogniser for the chosen language, up to 3 s) on this device. Show one of: "Live transcription available", "Live transcription not available for <language> on this device - recordings are still analysed". If not available, hide the Live transcription panel on Record and use the space for the waveform.
3. Record layout: make the live waveform at least one third of the left column height and full column width; add a horizontal level bar with a marked "good" band and a "Too quiet - move closer to the microphone" message below it (use the level the module already computes). When both tasks are recorded, show Next test as the primary button in the place of Record; keep Repeat test as a secondary button.
4. Not scored: when the selected script is marked draft, or no transcription was produced, show the result as a grey chip "Not scored - language not validated" instead of the red Flagged state, omit word match, and set a status field (e.g. scoreStatus: "not_scored", reason: "draft_language" | "no_transcription") in the data handed to the combined report so it is not counted as a flag. Acoustic measurements are still shown and saved exactly as today.

DO NOT CHANGE

- Measurements, face/pose/audio/pupil processing, scoring formulas, thresholds and interpretation logic.
- Data written to Google Sheets and to JSON/CSV/PDF exports (column names, order and values).
- Element IDs, data-testid values, route names and existing Pinia store fields.
- Any screen or module not named in this prompt.
- Exception: step 4 adds the new scoreStatus and reason fields; add them as new columns at the end of any export or Google Sheets row, leaving existing columns unchanged.

ACCEPTANCE

- On an iPad where transcription is blocked, setup says so before recording, and Record shows no transcription panel.
- The waveform and level bar clearly move when speaking and show "Too quiet" when silent.
- After two recordings, Next test is the primary button where Record was.
- A Burmese draft-script run shows "Not scored - language not validated", no word match, and is not counted as Flagged in the combined report.
- An English run with transcription produces the same scores and saved values as before.
- No page scroll on Speech screens at 1080x810, 1133x744, 1180x820 and 1366x1024 (landscape).
- npx vitest run shows no new failures; add tests for the not-scored path. npm run build succeeds.
