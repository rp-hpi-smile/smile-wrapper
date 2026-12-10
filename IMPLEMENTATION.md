# SMILE Wrapper Application: Implementation

This document describes how the app is built today. It replaces the earlier `IMPLEMENTATION_PLAN.md`, which described a TypeScript, Pinia-results, traffic-light design that was not what shipped.

## Summary

SMILE Wrapper is a client-side Vue 3 app that runs four screening modules in sequence (Face, Speech, Pupil, Arm) behind one intake form, then shows a combined report. Each module keeps its own analysis code under `src/modules/`. The wrapper supplies participant data, camera cleanup, a navigation hub and the summary.

- Stack: Vue 3, Vue Router (memory history), Pinia, Vite, Vitest, plain JavaScript. The Pronator module is React 19 + TypeScript and is mounted into a Vue view.
- No backend. Modules send results to Google Sheets (Apps Script web apps) from the browser. The summary reads them back from Google Sheets.
- Session data is held in memory only. A refresh returns the user to the intake form.
- Deployment: GitHub Pages (`develop`) and AWS S3 + CloudFront (`master`). See [Build and deployment](#build-and-deployment).

## User flow

```
/ (IntakeView)  ->  /hub (HubView)  ->  /summary (SummaryView)
                      |- /hub/smilefa   Face
                      |- /hub/speech    Speech
                      |- /hub/plr       Pupil
                      `- /hub/pronator  Arm
```

1. **Intake** (`/`): full name, age, sex and a five-item safety checklist. The participant ID is `<full name> - DDMMYYYY`. The session ID is an MD5 of a timestamp plus randomness, so it never contains identifying data. An urgent-symptoms warning is always shown. Saving writes the intake to the Pinia store and opens the hub.
2. **Hub** (`/hub`): sidebar with the four modules in order (Face, Speech, Pupil, Arm). `/hub` redirects to `/hub/smilefa`. Modules can be opened in any order. A tick appears beside a module once it reports a status.
3. **Summary** (`/summary`): a "Summary" button appears once all four modules have a status. The view mounts the Summary module for the current participant. "New Participant" routes to intake and then clears the store.

## Repository layout

```
src/
  main.js                  App bootstrap: Pinia + router
  App.vue                  Renders <RouterView />
  router/index.js          Routes (memory history)
  stores/session.js        Pinia store: intake + per-module status
  views/
    IntakeView.vue         Participant intake + safety checklist
    HubView.vue            Sidebar, module outlet, Summary button
    SummaryView.vue        Mounts the Summary module
    modules/
      SmileFaView.vue      Step 1, Face
      SpeechView.vue       Step 2, Speech
      PlrView.vue          Step 3, Pupil
      PronatorView.vue     Step 4, Arm
  composables/
    useCameraGuard.js      Stops camera/mic streams when a module view unmounts
    useRandomIntake.js     Random test intake data
  utils/
    participant.js         Maps store sex/age to each module's expected values
    viewStyles.js          Attaches a module's CSS only while its view is mounted
    md5.js                 Session ID hashing
  modules/
    smilefa/               Face module (vanilla JS)
    speech/                Speech module (vanilla JS + workers)
    plr/                   Pupil module (vanilla JS)
    pronator/              Arm module (React + TypeScript)
    summary/               Combined report (vanilla JS, forked from SMILE-CombinedReport)
public/
  models/face_landmarker.task        MediaPipe model (Face)
  speech-asr/                        On-device transcriber engine (model fetched at build)
scripts/speech-asr/                  Build/fetch scripts for the transcriber
prototypes/android-asr/              Android in-browser ASR prototype
```

`HomeView.vue`, `AboutView.vue`, `AppView.vue`, `LoginView.vue`, `WebcamPreview.vue`, `stores/counter.js` and the `HelloWorld`/`TheWelcome`/icon components are not reachable from the intake, hub or summary flow. `AppView`, `HomeView` and `AboutView` are still registered under `/app`. `LoginView` is no longer routed: intake is now the first screen (see `.kiro/specs/intake-first-login-flow`).

## Shared state (`stores/session.js`)

| Field | Purpose |
|---|---|
| `participant_id`, `session_id` | Set by `setIntake` / `setSession` |
| `full_name`, `age`, `sex` | Intake values used to pre-fill modules |
| `moduleStatus` | `{ smilefa, speech, plr, pronator }`, each `idle`, `sent` or `done` |

- `sent`: the module triggered a Google Sheets send. `done`: finished with nothing sent.
- `reset()` clears everything for the next participant.
- Results are not stored in Pinia. Each module sends its own results to Google Sheets, and the Summary module reads them from there.
- `HubView` registers `window.__smileWrapper.onModuleStatus(name, status)`. Module code calls it on completion (Face `data/sheets.js`, Speech `routes/results.js`, Pupil `app/main.js`, Arm `integrations/sheetsExport.ts`). The hub stays mounted while modules swap, so no status is lost.

## Module integration

Each module view follows the same pattern: attach the module's CSS only while mounted, pre-fill participant fields from the store, mount the module into a ref element, and tear it down on unmount. `useCameraGuard()` stops every stream a view opened, including ones that resolve after the user navigated away, and retries transient `NotReadableError` / `AbortError` on Android.

| Module | View | Mount API | Pre-filled from store | Notes |
|---|---|---|---|---|
| Face | `SmileFaView.vue` | `init(el, { sessionId, onComplete })` from `smilefa/js/app.js` | Gender (via DOM after `init`) | See [Known gaps](#known-gaps) |
| Speech | `SpeechView.vue` | `mountSpeech` / `destroySpeech` / `navigate` from `speech/src/app/library.js` | `setParticipant({ participant, age, sex })`; participant code is the full name with filename-unsafe characters stripped | Keeps its own Session, Record, Results and Method routes and top bar |
| Pupil | `PlrView.vue` | `init(el, { name, age, gender })` / `destroy()` from `plr/app/main.js` | Name, age, gender | Needs an Android rear camera with torch for a real measurement |
| Arm | `PronatorView.vue` | `init(el, { name, gender, age })` from `pronator/src/main.tsx`, returns an unmount function | Name, gender, age | React root; the view unmounts it so the camera and CV worker are released |

`utils/participant.js` converts the store's sex value for each module: Face (`male`/`female`/`prefer_not`), Speech (`m`/`f`/`other`/`prefer_not_to_say`), Pupil and Arm (`male`/`female`/`other`/`prefer_not_to_say`).

### Module notes

- **Speech**: live transcription depends on the browser. Safari (desktop and iPad) and desktop Chrome work. Chrome on Android uses an on-device sherpa-onnx transcriber (engine in `public/speech-asr/`, 49 MB model fetched at build). Chrome on iPad, Brave and Firefox show a note. Details in `SPEECH_TRANSCRIPTION.md`.
- **Arm**: has its own Vitest, property-based tests and Playwright e2e under `src/modules/pronator`, excluded from the root test run.
- **Summary**: fork of SMILE-CombinedReport. `src/modules/summary/FORK.md` lists what was copied, excluded and adapted. It reads Face, Speech, Pupil and Arm records by participant from the configured sources (`config/sources.json`, Google Sheets by default) and exports a PDF.

## Testing

`npm test` runs `vitest --run` (jsdom) over the wrapper and the Speech, Summary and view tests.

- Included: `src/views/__tests__/SummaryView.test.js`, `src/views/modules/__tests__/SpeechView*.test.js`, `src/modules/speech/__tests__/local-asr.test.js`, `src/modules/summary/__tests__/*` (including property tests with fast-check).
- Excluded in `vitest.config.js`: `src/modules/pronator/**` and `src/modules/smilefa/js/tests/**`, which have their own harnesses.
- Linting: `npm run lint` (oxlint, then ESLint). Formatting: `npm run format` (Prettier).

## Build and deployment

- `npm run dev`: Vite dev server, base `/`.
- `npm run build`: Vite build. Base is `BASE_PATH` or `/smile-wrapper/`.
- **GitHub Pages** (`.github/workflows/deploy.yml`): runs on push to `develop`. Fetches and checksum-verifies the transcriber model, builds and publishes `dist/`. Live at https://rp-hpi-smile.github.io/smile-wrapper/.
- **AWS** (`.github/workflows/deploy-aws.yml`): runs on push to `master`. Builds with `BASE_PATH=/` and syncs to a private S3 bucket behind CloudFront. See `S3_CLOUDFRONT.md`.
- **Mobile**: `MOBILE_APP.md` describes wrapping the built `dist/` in a Flutter WebView for Android and iPadOS.

## Known gaps

- **Face consent screen**: `SmileFaView.vue` calls `init()` without `skipConsent`, so the Face module still shows its own welcome (S0) and consent/participant (S1) screens. The wrapper pre-fills gender after `init`. The `onComplete` callback only logs the result, and the commented-out cleanup of `window.__smileWrapper.onSmileFaComplete` is not active. Completion status reaches the hub through the Face module's Sheets send.
- **Unused template code**: the Vue scaffold components, `LoginView`, and `stores/counter.js` are not part of the flow.
- **Language**: the store holds no language field, so the wrapper does not pass one to the modules.
- **Date of birth**: intake collects age, not year of birth. Modules that need a year of birth use the current year minus age.
- **Scratch files**: `shot-tmp/` (tracked in git) holds a screenshot harness that is not part of the build.
- **Android transcription**: commit `d1d3c7e` added on-device transcription to Speech on Android. The "Current status" table in `SPEECH_TRANSCRIPTION.md` still says it is not integrated and needs updating. Open questions on accuracy and slower tablets remain there.

## Related documents

- `README.md`: overview and operator usage
- `SPEECH_TRANSCRIPTION.md`: live transcription findings and fixes
- `S3_CLOUDFRONT.md`: AWS hosting setup
- `MOBILE_APP.md`: Android and iPadOS packaging
- `src/modules/summary/FORK.md`: Summary module provenance
- `prototypes/android-asr/`: ASR prototype notes
- `.kiro/specs/`: specs for the intake-first flow, Speech participant code, and Summary import
