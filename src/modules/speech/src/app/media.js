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
import { state } from './state.js';
import { SCRIPTS } from '../data/scripts.js';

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
let asr = null;
let asrSession = null;   // { taskId, committed, interim, active, onUpdate, onError, restarts }

/* Rebuild text from the WHOLE result list on every event rather than
   appending from resultIndex: iOS/iPadOS Safari re-delivers earlier results
   (resultIndex 0) and often never marks them isFinal until the session ends,
   so the append-only approach duplicated text or captured nothing. */
function resultText(results){
  let fin = '', interim = '';
  for(let i=0;i<results.length;i++){
    const r = results[i];
    const s = r[0] ? r[0].transcript : '';
    if(r.isFinal) fin += s + ' '; else interim += s + ' ';
  }
  return { fin: fin.trim(), interim: interim.trim() };
}

function joinText(a, b){ return [a, b].filter(Boolean).join(' ').trim(); }

function publish(s){
  // Interim words are shown live via onUpdate and folded into the stored
  // transcript in onend (iOS may never flag them isFinal).
  state.tx[s.taskId] = joinText(s.committed, s.pendingFinal);
  if(s.onUpdate) s.onUpdate(joinText(s.committed, s.pendingFinal), s.interim);
}

function launch(s){
  const rec = new SR();
  rec.continuous = true;
  rec.interimResults = true;
  rec.lang = s.lang;
  rec.onresult = (e) => {
    const { fin, interim } = resultText(e.results);
    s.pendingFinal = fin; s.interim = interim;
    publish(s);
  };
  rec.onerror = (e) => {
    const code = e && e.error ? e.error : 'error';
    // 'no-speech' / 'aborted' are routine; anything else is worth showing.
    if(code !== 'no-speech' && code !== 'aborted'){
      s.lastError = code;
      if(s.onError) s.onError(code);
    }
    if(code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') s.fatal = true;
  };
  rec.onend = () => {
    // Fold this recogniser session's words into the committed transcript.
    s.committed = joinText(s.committed, s.pendingFinal || s.interim);
    s.pendingFinal = ''; s.interim = '';
    publish(s);
    if(asr === rec) asr = null;
    // Safari (and Chrome) end continuous sessions on silence/timeouts:
    // restart while the task is still recording.
    if(s.active && !s.fatal && s.restarts < 20){
      s.restarts++;
      try { asr = launch(s); } catch(err){ asr = null; }
    }
  };
  rec.start();
  return rec;
}

/* onUpdate(finalText, interimText) fires as results stream. Uses interim
   results so the operator can see the recogniser is working live.
   onError(code) fires for non-routine recogniser errors. */
export function startASR(lang, taskId, onUpdate, onError){
  const L = SCRIPTS[lang];
  if(!SR || taskId === 'vowel' || !L || !L.asr) return false;
  stopASR();
  const s = { taskId, lang: L.asr, committed: '', pendingFinal: '', interim: '',
              active: true, fatal: false, restarts: 0, onUpdate, onError, lastError: null };
  asrSession = s;
  try {
    asr = launch(s);
    return true;
  } catch(e){
    asr = null; asrSession = null;
    if(onError) onError(e && e.name ? e.name : 'start-failed');
    return false;
  }
}

/* Stop listening. The recogniser may still deliver its last (final) result
   after stop(); onresult/onend keep writing to state.tx for that task. */
export function stopASR(){
  if(asrSession) asrSession.active = false;
  asrSession = null;
  if(asr){ try { asr.stop(); } catch(e){} asr = null; }
}