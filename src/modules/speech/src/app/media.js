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
let asr = null, asrTimer = null;

/* onUpdate(finalText, interimText) fires as results stream. Uses interim
   results so the operator can see the recogniser is working live.
   onIssue(code) reports why no transcript is arriving: a recogniser error
   code, or 'no-audio' when no sound reaches it within 8 s (Chrome on
   Android and iPad gives the recogniser no audio while getUserMedia capture
   is open).
   onIssue(null) clears it once sound arrives.
   On Android Chrome, if on-device recognition is available for the language,
   the recogniser is started on our own mic track (processLocally +
   start(track)) so it shares the capture stream instead of being starved.
   Elsewhere, or when unavailable, the cloud recogniser starts as before. */
const ANDROID = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
async function localLang(code){
  if(!ANDROID || !SR.available) return null;
  const cands = [code, code.split('-')[0]].filter((x, i, a) => a.indexOf(x) === i);
  for(const lang of cands){
    try {
      const st = await SR.available({ langs:[lang], processLocally:true });
      if(st === 'available') return lang;
      if(st === 'downloadable' && SR.install) SR.install({ langs:[lang], processLocally:true }).catch(() => {});
    } catch(e){}
  }
  return null;
}
export function startASR(lang, taskId, onUpdate, onIssue, track){
  const L = SCRIPTS[lang];
  if(!SR || taskId === 'vowel' || !L.asr) return false;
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
    if(!track || !ANDROID || !SR.available){ asr.start(); return true; }
    localLang(L.asr).then((local) => {
      if(asr !== mine) return;                 // stopped while checking
      try {
        if(local){ asr.lang = local; asr.processLocally = true; asr.start(track); }
        else asr.start();
      } catch(e){ issue('start-failed'); }
    });
    return true;
  } catch(e){ asr = null; return false; }
}

export function stopASR(){
  clearTimeout(asrTimer); asrTimer = null;
  if(asr){ try { asr.stop(); } catch(e){} asr = null; }
}
