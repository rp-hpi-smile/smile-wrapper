#!/bin/sh
# Downloads Scicom-intl/Tiny-Malaysian-STT-Transducer (Apache-2.0), streaming 640 ms export,
# pinned to a commit and checked against SHA-256, into web/model/.
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
REV=35449a782224a138e4d4f54bdad0259050c84cf1
URL=https://huggingface.co/Scicom-intl/Tiny-Malaysian-STT-Transducer/resolve/$REV/streaming/640ms
mkdir -p "$HERE/web/model"
cd "$HERE/web/model"
for f in encoder.int8.onnx decoder.int8.onnx joiner.int8.onnx tokens.txt; do
  [ -f "$f" ] || curl -fL -o "$f" "$URL/$f"
done
shasum -a 256 -c <<'EOF'
ff00dadbadbc3a7ad06ffb4110fb84c84e9986a9996453790d3719264e32af9a  encoder.int8.onnx
4402a37175b5e3c3c0c0c043757a491dd20e67347c55d90d3d3e0dec9b7a842e  decoder.int8.onnx
10c7a3acb2af86c36d26c8d4d37318ef9c546bb8707db9c0e6e47943d68522fe  joiner.int8.onnx
5e45859f93c2ee11bbc52cd8394a1c845814f7110fb25b25b68441187d585604  tokens.txt
EOF
