# Speech module: live transcription fixes

This document records why live transcription failed in the Speech module (`src/modules/speech`), what was found, and what was changed.

## Problem

Live transcription on the Record screen stayed empty on some devices. Recording and the acoustic analysis worked. The same problem occurs in the standalone [speechsignal](https://github.com/rp-hpi-smile/speechsignal) app, so the wrapper didn't introduce it. The wrapper's `capture.js` and `media.js` were identical to upstream when testing started.

## Earlier attempts (reverted)

Two earlier fixes ("Fix speech microphone on iPad" and "Fix transcription in speech module") changed when the AudioContext is created and how the transcript is rebuilt and restarted. They didn't fix the problem and were reverted.

## Findings

A temporary isolation page tested the browser's `SpeechRecognition` (the "recogniser") under different mic conditions:

| Test | What it does |
|---|---|
| A | Recogniser only, like Google's speech demo |
| B | Mic stream open (default settings), then recogniser |
| C | Mic stream open with the app's settings (echo cancellation, noise suppression and auto gain off), then recogniser |
| D | C plus the AudioContext and ScriptProcessor, which is exactly what the app does |
| E | Mic stream opened and closed, then recogniser |
| F | Recogniser first, then mic stream |
| G | Mic stream open, recogniser started on that track with `start(track)` |
| H, I | G with on-device recognition (`processLocally`), and installing the on-device language pack |

Results:

| Browser | Result | Cause |
|---|---|---|
| Safari, desktop and iPad | Works | None |
| Google Chrome, macOS desktop | Works (A, C and D all transcribe) | None |
| Chrome on Android (phone, Samsung tablet) | A and E work; B, C, F and G get no sound (`nomatch`) | The recogniser gets no audio while any `getUserMedia` stream is open. On-device recognition is unavailable on both the Android 10 phone and the Galaxy Tab A7 (SM-T505, Android 12, Chrome 158). On the tablet, `SpeechRecognition.available({ processLocally: true })` returned `unavailable` for every app language and `install()` returned `false`. This was checked over USB debugging. |
| Chrome on iPad | The recogniser fires `start`, `audiostart`, then `error: aborted` and `end` at once, even with no mic stream open | Chrome on iPad's recogniser aborts on start. The Chrome Speech Recognition permission was on and the mic was granted. `SpeechRecognition.available` doesn't exist there, so there's no on-device option either. Traced with Safari Web Inspector. |
| Brave (reports itself as Chrome) | `ERROR network` | Brave has no Google speech service |

Notes:

- The app must keep its mic stream open while recording, because the acoustic analysis needs the raw audio. On Chrome for Android, that stream blocks the recogniser. Chrome on iPad fails for a different reason: its recogniser aborts even without a stream.
- Google's own demo works on these devices because it doesn't open a mic stream of its own.
- The console warning "ScriptProcessorNode is deprecated" isn't the cause. Test C fails before any ScriptProcessor exists, and test D works on desktop Chrome.

### Feeding the cloud recogniser from Web Audio (Android)

The idea was to call `getUserMedia` once, fan the stream out with Web Audio, and give the cloud recogniser its own branch through `createMediaStreamDestination()` and `sr.start(track)`. It was tested on the Galaxy Tab A7 over USB debugging, using a speech clip generated with macOS `say`:

| Run | Result |
|---|---|
| Clip played into a destination track passed with `sr.start(track)`, no mic stream open | `audiostart`, then `nomatch`; nothing heard |
| Same, with the clip also played through the tablet's speaker | Transcribed "thank you very much", which it picked up from the speaker through the mic |

In cloud mode, Chrome on Android ignores the passed track and always captures the physical mic itself. A Web Audio fan-out can't reach it, and calling `getUserMedia` once doesn't help, because the app's capture is what starves the recogniser's mic. Only on-device recognition (`processLocally`) consumes a passed track.

The Web Speech API also has no way for a page to send raw PCM to Google's servers. Chrome sends audio over its own internal connection. Streaming PCM to a cloud speech service such as Google Cloud Speech-to-Text would need credentials held by a backend, and would send patient audio off the device. That is the server-side option ruled out below.

## Changes

### `cf64259` Add checks for transcription access

The transcript panel used to stay empty without explanation. It now explains why.

- `media.js`: `startASR` takes an optional `onIssue(code)` callback.
  - It reports `no-audio` when no sound reaches the recogniser within 8 seconds.
  - It reports recogniser errors such as `network` and `not-allowed`.
  - It ignores `no-speech` and `aborted`.
  - It clears the message once sound arrives.
  - `stopASR` cancels the timer.
- `record.js`: the panel shows an amber note above any transcript text, which is cleared at each new recording.
  - **`no-audio`:** recommends Safari on iPad or Chrome on desktop.
  - **`network`:** says the browser can't reach its speech service (Brave).
  - **Permission errors:** says transcription is blocked by browser or device settings.
  - **Any other error:** shows the error code.
  - Every note confirms that recording and acoustic measures still work.
- The "browser not supported" message now mentions Safari.

Known side effect: in a working browser, the `no-audio` note appears if the participant is silent for 8 seconds. It clears when they speak.

### `f71b349` Use on-device transcription on Android Chrome

This change tries to make transcription work on Android Chrome without a second mic stream.

- `capture.js`: new `micTrack()` returns the live mic track.
- `record.js`: passes `micTrack()` to `startASR`.
- `media.js`: on Android only, before starting the recogniser:
  - **Pack available:** it asks `SpeechRecognition.available({ langs, processLocally: true })` for the session locale, then for its base language (for example `en-SG`, then `en`). If one is available, it sets `processLocally = true` and calls `start(track)`, so the recogniser shares the app's mic stream.
  - **Pack downloadable:** it starts `SpeechRecognition.install()` in the background. Later recordings can then use the pack.
  - **No pack:** it starts the cloud recogniser as before, and the `no-audio` note still appears.
- The `no-audio` note now names Chrome on both Android and iPad.

Safari, desktop Chrome and iPad Chrome follow the same code path as before. This change hasn't been tested on a device that has an on-device pack. Devices without one behave as they did after `cf64259`.

### Report Chrome on iPad's immediate abort

Chrome on iPad showed the misleading `no-audio` note after 8 seconds, because `startASR` ignored the `aborted` error.

- `media.js`: `aborted` is now reported. When the app's own `stopASR()` stops the recogniser, any `aborted` it raises is still ignored, because `stopASR()` clears the recogniser first.
- `record.js`: the note for `aborted` says Chrome on iPad cannot transcribe and recommends Safari on iPad.

## Decision: no server-side transcription

Sending recorded audio to a transcription service (for example Whisper or a cloud speech API) would make transcripts work in every browser. It was rejected to protect patient privacy. It would also contradict the upstream privacy design, which allows no runtime network calls except the browser's own `SpeechRecognition` and the opt-in Google Sheet upload of measurements (never audio).

## Kept in view: in-browser transcription after recording

A speech model running in the browser, such as Whisper compiled to WebAssembly, could transcribe the PCM the app already records once each task ends. The audio would stay on the device, so this respects the privacy decision above. It would give transcripts on Android Chrome, and on Chrome on iPad, Brave and Firefox too.

Costs:

- A one-time model download per device, roughly 40 to 150 MB, hosted with the app.
- Some seconds of processing per task on a mid-range tablet.
- A new dependency in a module that upstream keeps dependency-free.
- Transcripts appear after each task instead of live.
- Uncertain accuracy for Malay, Tamil and Burmese with small models.

This option was deferred at first, then prototyped for Android Chrome (below).

## Prototype: live in-browser transcription on Android Chrome

Branch `prototype/android-in-browser-asr`, folder `prototypes/android-asr/`. Its README has the details and how to rerun it. `INTEGRATION.md` there proposes how it would go into the module.

- **Engine:** sherpa-onnx v2.0.3, built for the browser from source, running in a Web Worker on one thread.
- **Model:** Tiny-Malaysian-STT-Transducer (Apache-2.0), streaming 640 ms export. One 49 MB model covers English, Mandarin, Malay and Tamil.
- **Audio path:** the worker gets the same 4096-sample chunks that `capture.js` already records. It's streaming, so the transcript stays live. This replaces the after-recording Whisper idea above.
- **Privacy:** audio never leaves the device.

Results on the Galaxy Tab A7:

| Measure | Result |
|---|---|
| Load | 10–13 s, so it would start on the Session screen |
| Speed | 1.2–1.5× real time; final text 0.5–1.0 s after the audio ends |
| Memory | About 111 MB |
| English, real speech through the tablet mic | Exact |
| English, Malay, Tamil (macOS voices) | Exact or one word wrong |
| Mandarin, real speech | About a third of the characters wrong |
| Mandarin, macOS voices | Varies with the voice, from 1–2 characters wrong to mostly wrong |

Open questions:

- Mandarin accuracy with native speakers.
- Variability between identical runs, possibly `ScriptProcessor` buffer drops.
- The speed margin on slower tablets.
- Where the 64 MB of engine and model files live in the deployment.

## Current status

| Browser | Live transcription |
|---|---|
| Safari, desktop and iPad | Works |
| Google Chrome, desktop | Works |
| Chrome on Android | Not possible with the browser recogniser on the tested devices, so the note is shown. `f71b349` would use an on-device pack on a device that offers one. The in-browser prototype works on the Galaxy Tab A7 but isn't integrated yet. |
| Chrome on iPad | Not possible (the recogniser aborts on start); the note recommends Safari |
| Brave, Firefox | Not available; the note or "not supported" message is shown |

Recommendation for operators: use Safari on iPads, and Chrome or Safari on desktop.
