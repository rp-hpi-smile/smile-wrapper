/* ==========================================================================
   Model reading playback + live SpeechRecognition transcription.
   Ported from the prototype. Behaviour preserved:
     - "Play model" prefers a recorded human file audio/<lang>_<task>.mp3,
       falling back to speechSynthesis at the language's TTS locale.
     - Playback stops automatically when recording starts (caller does this).
     - The playback count per task is recorded into state.played and exported.
     - Hokkien (nan) has no recogniser and no synthetic voice: transcript,
       word accuracy and text sentiment are unavailable.
   ========================================================================== */
import { state, notify } from './state.js';
import { SCRIPTS } from '../data/scripts.js';
import { setChunkTap } from './capture.js';
import { LOCAL_LANGS, startLocal, pushLocal, finishLocal, localStatus } from './local-asr.js';

/* ---- TTS voice resolution ------------------------------------------- */
export function ttsVoice(code){
  if(!code || !window.speechSynthesis) return null;
  const vs = speechSynthesis.getVoices() || [];
  const base = code.split('-')[0];
  return vs.find(v => v.lang.replace('_','-').toLowerCase() === code.toLowerCase())
      || vs.find(v => v.lang.replace('_','-').toLowerCase().startsWith(base+'-'))
      || vs.find(v => v.lang.toLowerCase().startsWith(base)) || null;
}

export function modelAvailable(lang){
  const L = SCRIPTS[lang];
  return { file:true, tts: !!ttsVoice(L.tts), code: L.tts };
}

/* ---- playback -------------------------------------------------------- */
let audioEl = null;

export function modelPlaying(){
  return !!audioEl || (window.speechSynthesis && speechSynthesis.speaking);
}

export function stopModel(onChange){
  if(audioEl){ audioEl.pause(); audioEl = null; }
  if(window.speechSynthesis) speechSynthesis.cancel();
  if(onChange) onChange();
}

export function playModel(lang, taskId, rate, onChange){
  stopModel();
  const L = SCRIPTS[lang], sc = L[taskId]; if(!sc) return;
  state.played[taskId] = (state.played[taskId]||0) + 1;
  const url = 'audio/' + lang + '_' + taskId + '.mp3';
  const a = new Audio(url);
  a.onerror = () => { audioEl = null; speakFallback(lang, sc.line, L.tts, rate, onChange); };
  a.onended = () => { audioEl = null; if(onChange) onChange(); };
  a.play().then(() => { audioEl = a; if(onChange) onChange(); })
          .catch(() => { audioEl = null; speakFallback(lang, sc.line, L.tts, rate, onChange); });
}

function speakFallback(lang, text, code, rate, onChange){
  if(!window.speechSynthesis){
    alert('No recorded model file found at audio/'+lang+'_*.mp3, and this browser has no speech synthesiser.');
    if(onChange) onChange(); return;
  }
  const v = ttsVoice(code);
  if(!v){
    alert('No recorded model file found, and no '+(code||'matching')+' synthetic voice is installed on this device. Record a native speaker and save it as audio/'+lang+'_read.mp3');
    if(onChange) onChange(); return;
  }
  const u = new SpeechSynthesisUtterance(text);
  u.voice = v; u.lang = v.lang; u.rate = rate || 0.9;
  u.onend = () => { if(onChange) onChange(); };
  speechSynthesis.speak(u);
  if(onChange) onChange();
}

/* ---- live transcription --------------------------------------------- */
export const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let asr = null, asrTimer = null;

/* onUpdate(finalText, interimText) fires as results stream. Uses interim
   results so the operator can see the recogniser is working live.
   onIssue(code) reports why no transcript is arriving: a recogniser error
   code, or 'no-audio' when no sound reaches it within 8 s (Chrome on
   Android and iPad gives the recogniser no audio while getUserMedia capture
   is open).
   onIssue(null) clears it once sound arrives.
   On Android the browser recogniser gets no audio while capture is open, so
   English, Mandarin, Malay and Tamil are transcribed in the page instead
   (local-asr.js), from the chunks capture.js records. Its issue codes are
   'local-loading', 'local-slow' and 'local-failed'. */
const ANDROID = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
export function useLocalASR(lang){ return ANDROID && LOCAL_LANGS.includes(lang); }
let localTask = null, localUpdate = null;
export function startASR(lang, taskId, onUpdate, onIssue){
  const L = SCRIPTS[lang];
  if(taskId === 'vowel' || !L.asr) return false;
  if(useLocalASR(lang)){
    const ok = startLocal(
      (text) => { state.tx[taskId] = text; if(onUpdate) onUpdate(text, ''); },
      (code) => { if(onIssue) onIssue(code); });
    if(!ok){ if(onIssue) onIssue('local-failed'); return false; }
    localTask = taskId; localUpdate = onUpdate;
    setChunkTap(pushLocal);
    return true;
  }
  if(!SR) return false;
  try {
    asr = new SR();
    asr.continuous = true;
    asr.interimResults = true;
    asr.lang = L.asr;
    let finalText = '';
    const mine = asr;
    const issue = (code) => { if(asr === mine && onIssue) onIssue(code); };
    const heard = () => { clearTimeout(asrTimer); issue(null); };
    asr.onaudiostart = () => {
      clearTimeout(asrTimer);
      asrTimer = setTimeout(() => issue('no-audio'), 8000);
    };
    asr.onsoundstart = heard;
    asr.onresult = (e) => {
      heard();
      let interim = '';
      for(let i=e.resultIndex;i<e.results.length;i++){
        const r = e.results[i];
        if(r.isFinal) finalText += r[0].transcript + ' ';
        else interim += r[0].transcript;
      }
      state.tx[taskId] = finalText.trim();
      if(onUpdate) onUpdate(finalText.trim(), interim.trim());
    };
    asr.onerror = (e) => {
      // 'aborted' is reported: our own stopASR() clears asr first, so issue()
      // ignores it, while Chrome on iPad aborts every recogniser on start.
      if(e.error === 'no-speech') return;
      clearTimeout(asrTimer); issue(e.error);
    };
    asr.start();
    return true;
  } catch(e){ asr = null; return false; }
}

/* Short check (up to timeoutMs, default 3 s) that live transcription can run
   for `lang` on this device: starts the recogniser and stops it again. Nothing
   is transcribed or kept. Resolves { ok, reason }; ok is null while the
   on-device transcriber is still loading.
   - no recogniser for the language (Hokkien) -> not available
   - Android + en/zh/ms/ta -> the on-device transcriber's load status
   - other Android languages -> not available (the browser recogniser gets no
     audio while the app records)
   - otherwise the browser recogniser must start (or reach audio) without an
     error, e.g. Chrome on iPad aborts on start -> not available */
export function probeASR(lang, timeoutMs){
  const L = SCRIPTS[lang];
  if(!L || !L.asr) return Promise.resolve({ ok:false, reason:'no-recogniser' });
  if(useLocalASR(lang)){
    const st = localStatus();
    return Promise.resolve({ ok: st === 'ready' ? true : st === 'failed' ? false : null, reason: 'local-' + st });
  }
  if(ANDROID) return Promise.resolve({ ok:false, reason:'android-no-audio' });
  if(!SR) return Promise.resolve({ ok:false, reason:'no-browser-recogniser' });
  if(asr) return Promise.resolve({ ok:true, reason:'running' });
  return new Promise((resolve) => {
    let done = false, r = null, okTimer = null, limit = null;
    const finish = (ok, reason) => {
      if(done) return;
      done = true;
      clearTimeout(okTimer); clearTimeout(limit);
      if(r){
        r.onstart = r.onaudiostart = r.onerror = r.onend = null;
        try { r.abort(); } catch(e){}
      }
      resolve({ ok, reason });
    };
    limit = setTimeout(() => finish(false, 'timeout'), timeoutMs || 3000);
    try {
      r = new SR();
      r.lang = L.asr;
      r.continuous = false;
      r.interimResults = false;
      r.onaudiostart = () => finish(true, 'audio');
      // some browsers abort right after start, so wait a moment before trusting it
      r.onstart = () => { okTimer = setTimeout(() => finish(true, 'started'), 700); };
      r.onerror = (e) => finish(e.error === 'no-speech', e.error || 'error');
      r.onend = () => finish(false, 'ended');
      r.start();
    } catch(e){ finish(false, 'start-failed'); }
  });
}

export function stopASR(){
  clearTimeout(asrTimer); asrTimer = null;
  if(asr){ try { asr.stop(); } catch(e){} asr = null; }
  if(localTask){
    // the final text arrives about 1 s later; Results re-renders on notify()
    const id = localTask, update = localUpdate;
    localTask = null; localUpdate = null;
    setChunkTap(null);
    finishLocal().then((text) => {
      if(text === null) return;
      state.tx[id] = text;
      if(update) update(text, '');
      notify();
    });
  }
}
