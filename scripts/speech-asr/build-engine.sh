#!/bin/sh
# Builds the sherpa-onnx browser engine into $1 (sherpa-onnx-wasm-web.js, sherpa-onnx-wasm-web.wasm
# and the sherpa-onnx-asr.js API wrapper).
#
# - sherpa-onnx v2.0.3, official build-wasm-simd-web.sh target. The npm "sherpa-onnx"
#   package is a Node-only build (NODERAWFS) and does not run in a browser.
# - Emscripten 4.0.23 (the version sherpa-onnx pins). The emsdk checkout uses the matching
#   4.0.23 tag; emsdk's main branch needs Python 3.10+.
# - INITIAL_MEMORY is lowered from 512MB to 64MB (memory still grows as needed). A Galaxy
#   Tab A7 could not allocate 512MB on a page reload.
#
# The app's engine is committed in public/speech-asr/<version>/ and isn't rebuilt by CI. After
# rebuilding it, use a new version folder (see fetch-assets.sh) and update engine.sha256:
#   (cd public/speech-asr/<version> && shasum -a 256 sherpa-onnx-*) > scripts/speech-asr/engine.sha256
#
# Needs git, cmake, make and python3. Takes about 10 minutes and about 3 GB in $WORK.
# Usage: build-engine.sh <output dir>
set -eu
OUT=$(mkdir -p "$1" && cd "$1" && pwd)
WORK=${WORK:-${TMPDIR:-/tmp}/sherpa-onnx-web-build}
mkdir -p "$WORK"
cd "$WORK"
[ -d emsdk ] || git clone -q --depth 1 --branch 4.0.23 https://github.com/emscripten-core/emsdk.git emsdk
[ -d sherpa-onnx ] || git clone -q --depth 1 --branch v2.0.3 https://github.com/k2-fsa/sherpa-onnx.git sherpa-onnx
(cd emsdk && ./emsdk install 4.0.23 && ./emsdk activate 4.0.23)
. "$WORK/emsdk/emsdk_env.sh"
cd sherpa-onnx
sed -i.bak 's/-s INITIAL_MEMORY=512MB/-s INITIAL_MEMORY=64MB/' wasm/wasm-common.cmake
grep -q 'INITIAL_MEMORY=64MB' wasm/wasm-common.cmake
./build-wasm-simd-web.sh
cp build-wasm-simd-web/install/bin/wasm/web/sherpa-onnx-wasm-web.js \
   build-wasm-simd-web/install/bin/wasm/web/sherpa-onnx-wasm-web.wasm \
   wasm/asr/sherpa-onnx-asr.js "$OUT/"
echo "Engine copied to $OUT"
