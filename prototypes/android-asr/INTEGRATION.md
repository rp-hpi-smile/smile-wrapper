# Design: in-browser transcription in the Speech module

Status: approved, and implemented on `prototype/android-in-browser-asr`. The implementation differs from the proposal below in these ways:

- **Assets:** the 15 MB engine is committed under `public/speech-asr/<version>/`, built once with `scripts/speech-asr/build-engine.sh` and pinned by `scripts/speech-asr/engine.sha256`. Both deploy workflows run `scripts/speech-asr/fetch-assets.sh`. It verifies the engine, then downloads and checks the 49 MB model into that folder's `model/`, which is git-ignored and cached with `actions/cache`.
- **Loading:** audio from a recording that starts while the model is still loading is queued in the worker and transcribed once it's ready, so it isn't lost.
- **Resampling:** the worker resamples with a 4th-order Butterworth low-pass at 7.2 kHz, then linear interpolation, keeping state across chunks.
- **Falling behind:** live updates continue. The note says the full transcript arrives after stop, and the worker keeps decoding everything.

The original proposal follows. When it was written, nothing in `src/` had changed. It describes how the prototype in this folder would go into `src/modules/speech` for Android Chrome. Safari and desktop Chrome keep the browser's `SpeechRecognition`.

## When it's used

On Android, the app would use the in-browser recogniser (called "local ASR" below) instead of `SpeechRecognition`. Android Chrome's recogniser gets no audio while the app captures, and Chrome offers no on-device pack on the tested tablet. This replaces the on-device branch from `f71b349` (`processLocally` with `start(track)`), which the tablet can't use. Chrome on iPad, Brave and Firefox could use local ASR later too, but that isn't in scope.

## Changes

New files, kept separate so the upstream-forked files change as little as possible:

- `src/modules/speech/src/app/local-asr.js`: a small wrapper around the worker, with `preload()`, `start(taskId, onUpdate)`, `push(chunk, fsIn)`, `finish()` returning the final text, `status()` and `destroy()`.
- `src/modules/speech/src/app/local-asr.worker.js`: the prototype's `asr-worker.js`, loaded with `new URL(..., import.meta.url)` like `analysis.worker.js`.
- Engine and model files, served as static files with the app (see "Assets").

Edits to forked files, each a few lines:

- **`capture.js`:** while a task is recording, `onaudioprocess` also passes each chunk and `ctx.sampleRate` to a registered tap. This adds a `setChunkTap(fn)` export. Capture and analysis are unchanged.
- **`media.js`:**
  - `startASR` and `stopASR` route to `local-asr.js` on Android, with the same `onUpdate(final, interim)` and `onIssue(code)` callbacks.
  - `stopASR` stores the final text in `state.tx[taskId]` when it arrives, about 1 s after stop, then calls `notify()`. The analysis runs for longer than that, so Results normally already has the final transcript when it's shown.
- **`session.js`:** after `initMic()` succeeds on Android, it calls `preload()` and shows a "Transcriber: loading / ready / unavailable" row next to the existing permission row. Loading takes 10–13 s, so it has to start here, not when recording starts.
- **`library.js`:** `destroySpeech()` also calls `destroy()`, which terminates the worker and frees about 110 MB.
- **`record.js`:** if a recording starts before the model is ready, or the model can't load, the existing transcript note says so.

## Audio path

- **Resampling:** chunks go to the worker at the capture's native rate (48 kHz on the tablet). The prototype resampled linearly in the worker. The integration would use sherpa-onnx's own resampler, which needs one constant input rate per stream, or the app's filtered `DSP.resample`, with its filter state kept across chunks.
- **Live text:** partial text arrives about every 0.64 s and goes to the existing transcript panel.
- **Speed check:** the worker reports its real-time factor. If decoding falls behind (below about 1.05× for several seconds), the app stops live updates and decodes the rest after stop. Then the transcript arrives late, but nothing is lost.

## Assets and deployment

| File | Size | Source |
|---|---|---|
| `sherpa-onnx-wasm-web.wasm`, `.js` | 15 MB | Built by `build-engine.sh` (sherpa-onnx v2.0.3, Emscripten 4.0.23, 64 MB initial memory) |
| `encoder`, `decoder`, `joiner` `.int8.onnx`, `tokens.txt` | 49 MB | `fetch-model.sh`, pinned commit and SHA-256 |

These need a decision:

- **Engine:** commit it (15 MB, rebuilt rarely), or build it in CI. A CI build adds about 10 minutes and the Emscripten toolchain to every deploy.
- **Model:** download it during the deploy workflow with `fetch-model.sh`, so it stays out of git, or commit it with Git LFS.
- **Serving:** put both under `public/speech-asr/` so Vite copies them to `dist` without bundling them. GitHub Pages and CloudFront serve them from the app's own origin, so there's no CDN and no third-party request.
- **Caching:** each tablet downloads about 64 MB once, and the browser's HTTP cache keeps it. Use long cache lifetimes, with versioned file names.

## Privacy and licences

- **Privacy:** audio goes only from `capture.js` to a worker in the same page. The only network requests are for the engine and model files from the app's own origin. This matches the upstream privacy statement and the rule against server-side transcription.
- **Licences:** sherpa-onnx is Apache-2.0, ONNX Runtime (built into the engine) is MIT, and the model is Apache-2.0. Add a NOTICE with their attributions.

## Risks and open questions

1. **Mandarin accuracy:** Mandarin was weak on real speech, so test it with native speakers before relying on it or on the word-accuracy score for Mandarin sessions. English, Malay and Tamil were close to exact on clean speech.
2. **Speed margin:** the A7 decodes at 1.3× real time. Slower tablets may need the after-stop fallback above. Test on the actual clinic tablets.
3. **Buffer drops:** results varied between identical runs. A busy main thread can make `ScriptProcessor` drop buffers, and that would also affect the app's own recordings. Measure it in the integrated app.
4. **Model maturity:** the model was first published on 15 November 2026, and its accuracy figures are the authors' own. Pin the version, and recheck any update before adopting it.
5. **Upstream divergence:** the forked files get small hooks, and most of the code lives in new files. Offer the change upstream (speechsignal) so the fork doesn't drift.
