#!/bin/sh
# Streams web/clips/<lang>.wav through the tablet page's ScriptProcessor -> worker path over CDP
# and prints the final transcript and timings. Load the model on the page first.
# Usage: tools/run-clips.sh [en zh ms ta]
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
for l in ${@:-en zh ms ta}; do
  node "$HERE/cdp.mjs" "(async () => { const n0 = window.asrLog.length;
    const b = new Uint8Array(await (await fetch('clips/$l.wav')).arrayBuffer());
    let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768));
    await window.runClip(btoa(s));
    return await new Promise(r => { const t = setInterval(() => { const d = window.asrLog.slice(n0).find(x => x.type === 'final' || x.type === 'error');
      if (d) { clearInterval(t); r('$l | ' + document.getElementById('log').textContent.trim().split('\n').slice(-2).join(' | ')); } }, 200);
      setTimeout(() => r('$l timeout'), 120000); }); })()"
done
