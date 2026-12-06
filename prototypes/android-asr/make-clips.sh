#!/bin/sh
# macOS only: speaks each language's reading sentence with a system voice into web/clips/<lang>.wav
# (32-bit float, 16 kHz mono). Sentences are from src/modules/speech/src/data/scripts.js.
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$HERE/web/clips"
cd "$HERE/web/clips"
mk() { say -v "$2" -o "$1.aiff" "$3" && afconvert -f WAVE -d LEF32@16000 -c 1 "$1.aiff" "$1.wav" && rm "$1.aiff"; }
mk en Daniel 'The park is far from the blue school, but Peter needs to see his mother at three.'
mk zh Tingting '妈妈今天去书店，买了三本新书，弟弟在家喝了一大杯苦茶。'
# Mandarin is voice-sensitive: the lower-quality Eddy, Flo and Grandpa voices transcribe far worse.
mk zh-flo 'Flo (Chinese (China mainland))' '妈妈今天去书店，买了三本新书，弟弟在家喝了一大杯苦茶。'
mk ms Amira 'Bapa saya membeli tiga buah buku biru di kedai berhampiran pokok besar itu.'
mk ta Vani 'அப்பா காலையில் கடைக்குச் சென்று இரண்டு புதிய புத்தகங்களை வாங்கினார்.'
ls -l
