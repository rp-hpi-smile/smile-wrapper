#!/bin/sh
# Prepares the Speech module's in-browser transcriber in public/speech-asr/<version>/, which
# Vite copies to dist/ unchanged. Run before `npm run build`; both deploy workflows do this.
#
# - The engine (sherpa-onnx-wasm-web.js/.wasm, sherpa-onnx-asr.js) is committed. This script
#   only checks it against engine.sha256. To rebuild it, run build-engine.sh <that folder>,
#   then update engine.sha256.
# - The model (49 MB) is not committed. It's downloaded at a pinned commit and checked
#   against SHA-256 by fetch-model.sh, which skips files that are already present.
#
# The version folder is part of every URL, because the AWS deploy caches non-index files as
# immutable for a year. ASR_VERSION must match ASSET_VERSION in
# src/modules/speech/src/app/local-asr.js (a unit test checks this). Use a new folder name
# when the engine or model changes.
set -eu
ASR_VERSION=sherpa-onnx-2.0.3_tms-transducer-640ms-35449a7
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
DIR="$ROOT/public/speech-asr/$ASR_VERSION"
(cd "$DIR" && shasum -a 256 -c "$ROOT/scripts/speech-asr/engine.sha256")
sh "$ROOT/scripts/speech-asr/fetch-model.sh" "$DIR/model"
du -sh "$DIR"
