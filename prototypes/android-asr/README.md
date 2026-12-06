# Prototype: in-browser transcription for Android Chrome

A standalone test page, not part of the app. It checks whether a speech model running in the browser can transcribe the Speech module's audio on Android Chrome. There, the browser's `SpeechRecognition` gets no audio while the app records (see `SPEECH_TRANSCRIPTION.md`). Audio stays on the device.

- **Engine:** [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) v2.0.3 (Apache-2.0), built for the browser with WebAssembly, running in a Web Worker on one thread.
- **Model:** [Scicom-intl/Tiny-Malaysian-STT-Transducer](https://huggingface.co/Scicom-intl/Tiny-Malaysian-STT-Transducer) (Apache-2.0), streaming 640 ms export. One model covers English, Mandarin, Malay and Tamil, at 49 MB in 8-bit.
- **Capture:** the page captures audio exactly as `src/modules/speech/src/app/capture.js` does: `getUserMedia` with echo cancellation, noise suppression and auto gain off, then a 4096-sample `ScriptProcessor`. Each chunk is posted to the worker.

## Files

| File | Purpose |
|---|---|
| `web/index.html` | Test page: load the model, record from the mic or play a clip through the capture path, and show the transcript, input level and timings |
| `web/asr-worker.js` | Worker: loads the engine and model, decodes chunks, posts partial and final text |
| `../../scripts/speech-asr/build-engine.sh` | Builds `sherpa-onnx-wasm-web.js` and `.wasm` from source with Emscripten 4.0.23, with initial memory lowered to 64 MB. Shared with the app's CI build. |
| `../../scripts/speech-asr/fetch-model.sh` | Downloads the model at a pinned commit and checks SHA-256. Shared with the app's CI build. |
| `make-clips.sh` | macOS only. Makes the reading-sentence clips with system voices. |
| `tools/cdp.mjs` | Runs JavaScript in the tablet's Chrome tab over USB debugging |
| `tools/run-clips.sh` | Plays each clip through the tablet page's capture path and prints the transcript and timings |
| `tools/app-clip.sh` | Records one task in the integrated app while playing a clip through the tablet speaker, then prints the transcript panel. Don't open Results while testing: it auto-sends the session to the configured Google Sheet. |

The engine, model and clips are git-ignored. Recreate them with the three scripts.

The prototype has since been integrated into the Speech module (see `INTEGRATION.md`). The app's worker is `src/modules/speech/src/app/local-asr.worker.js`, its engine is committed in `public/speech-asr/<version>/`, and `scripts/speech-asr/fetch-assets.sh` downloads its model.

## Running it on an Android tablet

```sh
../../scripts/speech-asr/build-engine.sh web && ../../scripts/speech-asr/fetch-model.sh web/model && ./make-clips.sh
(cd web && python3 -m http.server 8090 --bind 127.0.0.1) &
adb reverse tcp:8090 tcp:8090                              # tablet opens http://localhost:8090 as a secure context
adb forward tcp:9222 localabstract:chrome_devtools_remote  # for tools/
adb shell am start -a android.intent.action.VIEW -d http://localhost:8090/ com.android.chrome
```

Then tap **Load model**, and either **Record from mic** or run `tools/run-clips.sh` from the Mac. Keep the tablet awake (Developer options → Stay awake), or Chrome freezes the page.

## Results (Galaxy Tab A7 SM-T505, Android 12, Chrome 158)

| Measure | Result |
|---|---|
| Load (compile engine, start model) | 10–13 s |
| Speed | 1.2–1.5× real time on one thread; stayed at 1.3× over a 41 s continuous run |
| Final text after the audio ends | 0.5–1.0 s |
| WebAssembly memory | 92 MB after load, 111 MB while decoding |

Transcripts of the reading sentences:

| Source | Result |
|---|---|
| English, real speech through the tablet mic | Exact |
| English, Malay and Tamil (macOS voices Daniel, Amira, Vani) | Exact, or one word wrong |
| Mandarin, macOS voice Tingting | 1 or 2 characters wrong |
| Mandarin, real speech through the tablet mic | About a third of the characters wrong, and the first word missing |
| Mandarin, macOS voices Flo, Eddy, Grandpa | Mostly wrong |

What didn't work:

- **The npm `sherpa-onnx` package:** it's built for Node only (NODERAWFS) and fails in a browser.
- **The default 512 MB initial memory:** the tablet couldn't allocate it on a page reload.
- **The 320 ms streaming export:** it ran at only 1.0–1.1× real time.
- **The CTC variant (`Tiny-Malaysian-STT-CTC`):** it's faster, but its English error rate is 32% at 640 ms on the model card.

Open questions:

- **Mandarin accuracy** with native speakers.
- **Variable results on repeat runs:** the same clip sometimes transcribed differently, or lost its opening words. A likely cause is `ScriptProcessor` dropping buffers while the main thread is busy.
- **Speed margin** on tablets slower than the A7.
