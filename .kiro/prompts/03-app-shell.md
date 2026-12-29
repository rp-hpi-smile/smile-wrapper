You are working in the GitHub repo rp-hpi-smile/smile-wrapper (Vue 3 + Vite + Pinia + vue-router), deployed to https://rp-hpi-smile.github.io/smile-wrapper/. The app runs on an iPad in landscape. An operator completes Intake, then runs the modules from the side menu in src/views/HubView.vue: Face (src/modules/smilefa, plain JS), Speech (src/modules/speech, plain JS), Pupil (src/modules/plr, plain JS), Pronator Drift (src/modules/pronator, React 19 + TypeScript) and the combined report (src/modules/summary).
Follow the TRON design guide in src/modules/pronator/Instructions_for_Kiro_TRON_Design_for_all_SMILE_Apps.txt and, once it exists, the shared tokens in src/styles/smile-tokens.css.

TASK: App shell, navigation and session flow. Change layout and flow only.

PROBLEMS SEEN ON IPAD

- After camera/microphone permission, the browser tab and address bars take ~140 px and cut off the top and bottom of module screens; the browser permission banner covers the camera view.
- The 200 px side menu stays open during camera and recording steps.
- HubView.vue .layout has min-width: 1100px, so 10.2-inch iPads (1080 px wide) scroll sideways.
- The language is chosen again inside Face and Speech.
- Speech "Participant code" was filled with the participant's full name.
- No guidance on iPad placement: the camera sat low, with a chair and the operator in frame.

CHANGES

1. Full-screen web app: add public/manifest.webmanifest (name and short_name "SMILE", display "standalone", orientation "landscape", start_url and scope matching the GitHub Pages base path, background_color and theme_color #050810, icons at 192 and 512 px). Link it from index.html and add apple-mobile-web-app-capable=yes, apple-mobile-web-app-status-bar-style=black-translucent and an apple-touch-icon.
2. Size the app shell, the hub and every module container to the visible viewport: height 100dvh (fallback 100vh), with padding from env(safe-area-inset-*). Remove fixed pixel heights that assume a full screen.
3. HubView.vue: remove min-width: 1100px. The layout must work from 1024 px wide upward.
4. Side menu: fold to a 64 px icon rail when a module enters a camera or recording step, and expand again on its result screen. Reuse the existing collapsed state in HubView.vue. Modules signal their phase with one small message, e.g. window.postMessage({type:"smile:phase", phase:"setup"|"capture"|"result"}), sent from each module's existing screen changes. The operator can still open the menu by hand.
5. Session set-up in Intake: add a Language field listing the languages both Face and Speech support (English, Mandarin, Bahasa Melayu, Tamil). Store it in the Pinia session store alongside the existing Intake data. Pass it to every language-aware module through the same mechanism that already passes participant details, pre-select it, and show it read-only with a "Change" link. Do not add a separate participant code: the existing participant ID ("<full name> - DDMMYYYY") is the only identifier. Show it read-only, labelled "Participant ID", in place of each module's name field (Speech "Participant code", Face/Pronator "Full name", Pupil "Name"). Each module still records and sends the full name, so Google Sheets data and the combined report's name matching are unchanged.
6. Placement card: after Intake and before the first camera step, show one screen: "Place the iPad on a stand at chest height, 1.5-2 m from the participant, with a plain wall behind. Nothing in front of the participant. Stand beside the iPad, out of the camera view." Buttons: "Got it" and "Don't show again" (remember in localStorage).

DO NOT CHANGE

- Measurements, face/pose/audio/pupil processing, scoring formulas, thresholds and interpretation logic.
- Data written to Google Sheets and to JSON/CSV/PDF exports (column names, order and values).
- Element IDs, data-testid values, route names and existing Pinia store fields.
- Any screen or module not named in this prompt.

ACCEPTANCE

- Installed to the Home Screen, the app opens with no browser bars.
- No page scroll and nothing cut off on Intake, the hub and every module start/test/result screen at 1080x810, 1133x744, 1180x820 and 1366x1024 (landscape).
- No sideways scroll in the hub at 1080 px wide.
- The side menu folds automatically during Face, Speech, Pupil and Pronator capture and re-opens on results.
- The language chosen once in Intake is pre-selected in Face and Speech and shown with the participant ID in the combined report.
- Every module shows the session's participant ID read-only as "Participant ID", while the name each module writes to Google Sheets is still the full name.
- npx vitest run shows no new failures; npm run build succeeds.
