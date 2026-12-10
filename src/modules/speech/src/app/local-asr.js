/* ==========================================================================
   In-browser streaming transcription, for browsers whose SpeechRecognition
   gets no audio while the app captures the mic (Android). A Web Worker runs
   sherpa-onnx with the Tiny-Malaysian-STT-Transducer model on the same
   chunks capture.js records. Audio never leaves the page; the only network
   requests fetch the engine and model files from the app's own origin
   (public/speech-asr/<ASSET_VERSION>/: the engine is committed, the model
   is downloaded at deploy by scripts/speech-asr/fetch-assets.sh).
   Loading takes about 10-15 s on a mid-range tablet, so preloadLocal() is
   called when the mic is enabled on the Session screen.
   ========================================================================== */

// Must match ASR_VERSION in scripts/speech-asr/fetch-assets.sh (checked by a unit test).
export const ASSET_VERSION = 'sherpa-onnx-2.0.3_tms-transducer-640ms-35449a7';
// Languages the model was trained on.
export const LOCAL_LANGS = ['en', 'zh', 'ms', 'ta'];
// Seconds of audio the worker may fall behind before reporting 'local-slow'.
const SLOW_BACKLOG_S = 4;

let worker = null, status = 'idle';               // idle | loading | ready | failed
let session = null, nextSid = 0, pushedSec = 0;
const finishing = new Map();                       // sid -> resolve(text|null)
const listeners = new Set();

function setStatus(s){
  status = s;
  listeners.forEach((fn) => { try { fn(s); } catch(e){ console.error(e); } });
}
export function localStatus(){ return status; }
export function onLocalStatus(fn){ listeners.add(fn); return () => listeners.delete(fn); }

function assetBase(){
  const base = (import.meta.env && import.meta.env.BASE_URL) || '/';
  return new URL(base + 'speech-asr/' + ASSET_VERSION + '/', location.href).href;
}

function onMessage(e){
  const d = e.data;
  if(d.type === 'ready'){
    setStatus('ready');
    if(session) session.onIssue(null);
  } else if(d.type === 'error'){
    console.error('local ASR failed to load:', d.msg);
    fail();
  } else if(d.type === 'progress'){
    if(!session || d.sid !== session.sid) return;
    if(d.text !== null) session.onText(d.text);
    const behind = pushedSec - d.audioSec;
    if(behind > SLOW_BACKLOG_S && !session.slow){ session.slow = true; session.onIssue('local-slow'); }
    else if(session.slow && behind < 1){ session.slow = false; session.onIssue(null); }
  } else if(d.type === 'final'){
    const done = finishing.get(d.sid);
    if(done){ finishing.delete(d.sid); done(d.text); }
  }
}

function fail(){
  setStatus('failed');
  if(session){ session.onIssue('local-failed'); session = null; }
  finishing.forEach((done) => done(null)); finishing.clear();
}

/* Starts loading the engine and model in the background. Safe to call again. */
export function preloadLocal(){
  if(worker || status === 'failed') return;
  try {
    worker = new Worker(new URL('./local-asr.worker.js', import.meta.url));
  } catch(e){ console.error(e); setStatus('failed'); return; }
  worker.onmessage = onMessage;
  worker.onerror = (e) => { console.error('local ASR worker error', e.message); fail(); };
  setStatus('loading');
  worker.postMessage({ type: 'init', base: assetBase() });
}

/* Begins a transcript. onText(text) receives the whole transcript so far;
   onIssue(code|null) gets 'local-loading', 'local-slow', 'local-failed' or
   null when the issue clears. Returns false if the transcriber can't run. */
export function startLocal(onText, onIssue){
  preloadLocal();
  if(status === 'failed' || !worker) return false;
  session = { sid: ++nextSid, onText, onIssue, slow: false };
  pushedSec = 0;
  worker.postMessage({ type: 'start', sid: session.sid });
  if(status === 'loading') onIssue('local-loading');
  return true;
}

/* One capture chunk (any sample rate); copied, the caller keeps its buffer. */
export function pushLocal(pcm, fs){
  if(!session || !worker) return;
  pushedSec += pcm.length / fs;
  worker.postMessage({ type: 'audio', pcm, fs });
}

/* Ends the transcript. Resolves with the final text, or null if the
   transcriber failed. Usually resolves about 1 s after the audio ends, or
   later if loading or decoding was still behind. */
export function finishLocal(){
  if(!session || !worker) return Promise.resolve(null);
  const sid = session.sid;
  session = null;
  return new Promise((resolve) => {
    finishing.set(sid, resolve);
    worker.postMessage({ type: 'finish' });
  });
}

/* Terminates the worker and frees its memory (about 110 MB). */
export function destroyLocal(){
  if(worker){ worker.terminate(); worker = null; }
  session = null;
  finishing.forEach((done) => done(null)); finishing.clear();
  if(status !== 'idle') setStatus('idle');
}
