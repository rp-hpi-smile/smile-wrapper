#!/bin/sh
# Records one task in the app on the tablet while playing web/clips/<lang>.wav through the
# tablet speaker, then prints the transcript panel. The Speech module's Record screen must be
# open, with the mic enabled. Usage: tools/app-clip.sh <lang> [app url prefix]
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
b64=$(base64 -i "$HERE/../web/clips/$1.wav" | tr -d '\n')
node "$HERE/cdp.mjs" "(async () => {
  const wait = (ms) => new Promise((s) => setTimeout(s, ms));
  const rec = () => [...document.querySelectorAll('#speech-main button')].find((b) => /Record|Stop/.test(b.textContent));
  const ac = new AudioContext();
  const buf = await ac.decodeAudioData(Uint8Array.from(atob('$b64'), (c) => c.charCodeAt(0)).buffer);
  rec().click(); const t0 = performance.now();
  await wait(700);
  const src = ac.createBufferSource(); src.buffer = buf; src.connect(ac.destination); src.start();
  await new Promise((s) => (src.onended = s));
  await wait(700);
  const before = document.getElementById('liveTx').innerText.replace(/\s+/g, ' ');
  rec().click(); const tStop = performance.now();
  let after = '';
  for (let i = 0; i < 40; i++) { await wait(100); after = document.getElementById('liveTx').innerText.replace(/\s+/g, ' '); if (after !== before) break; }
  ac.close();
  return 'at stop: ' + before + '\n  final (' + Math.round(performance.now() - tStop) + ' ms after stop): ' + after;
})()" "${2:-http://localhost:5180}"
