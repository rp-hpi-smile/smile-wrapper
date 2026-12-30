/* ==========================================================================
   In-memory session state. NOTHING is written to localStorage,
   sessionStorage, IndexedDB or any other persistent store. A session exists
   only in memory and leaves only through explicit export. State survives
   navigation between routes because this module is a singleton.
   ========================================================================== */

export const FS = 16000 // analysis sample rate — resample once to 16 kHz

/* Central session object. Kept flat and serialisable-ish; audio PCM stays as
   Float32Array in memory and is only turned into WAV on export. */
export const state = {
  /* participant / setup (Route 1) */
  meta: { participant: '', age: '', sex: 'm', timepoint: '' },
  lang: 'en',
  /* language supplied by the host app (shown read-only with a "Change" link) */
  hostLocks: { lang: false },
  /* participant ID shown read-only in place of the participant code field;
     meta.participant (what is exported) is not changed by it */
  hostParticipantId: '',
  /* live-transcription check from session setup (media.js probeASR):
     ok = true | false | null (not checked yet / still checking) */
  asrCheck: { lang: null, ok: null, reason: '' },

  /* device / capture context */
  deviceId: null, // chosen microphone
  inputRate: 48000, // actual hardware rate; recorded in export metadata
  secureContext: typeof window !== 'undefined' ? window.isSecureContext : false,
  micPermission: 'unknown', // granted | denied | prompt | unknown
  fileMode: false, // true when running file:// (mic disabled, upload only)

  /* per-task capture + analysis */
  audio: {}, // { taskId: {pcm, fs, dur, clip, at} }
  res: {}, // { taskId: analysis result }
  tx: {}, // { taskId: transcript string }
  played: {}, // { taskId: model-playback count } — exported
  optVowel: false, // optional sustained-vowel task enabled

  /* results controls */
  baseline: null, // loaded prior session's results, or null
  cppsCal: null, // Praat calibration offset (dB), or null
  tab: 'pronunciation', // active parameter-deviation tab

  /* transient */
  busy: false, // analysis in progress
  exported: true, // false once a recording exists and hasn't been exported
}

/* ---- subscribers: routes register to re-render on state change -------- */
const subs = new Set()
export function subscribe(fn) {
  subs.add(fn)
  return () => subs.delete(fn)
}
export function notify() {
  for (const fn of subs) {
    try {
      fn()
    } catch (e) {
      console.error(e)
    }
  }
}

/* ---- helpers ---------------------------------------------------------- */
export function hasRecording() {
  return Object.keys(state.audio).length > 0
}
export function readingCaptured() {
  return !!state.audio.read
}
export function recordedCount() {
  return ['read', 'free', 'vowel'].filter((id) => state.audio[id]).length
}
export function requiredCount() {
  return state.optVowel ? 3 : 2
}

/* Mark that unexported recordings exist (drives the unload warning). */
export function markDirty() {
  state.exported = false
}
export function markExported() {
  state.exported = true
}

/* Pre-fill participant meta from the host app (e.g. the wrapper's session
   store). Call before mountSpeech() so the session route renders with these
   values; undefined fields are left unchanged and all fields stay editable. */
export function setParticipant({ participant, age, sex } = {}) {
  if (participant !== undefined) state.meta.participant = participant
  if (age !== undefined) state.meta.age = String(age)
  if (sex !== undefined) state.meta.sex = sex
}

/* Language supplied by the host app (the wrapper's Intake). Call before
   mountSpeech(). lang must be a SCRIPTS key; when locked the selector renders
   read-only with a "Change" link that makes it editable again. */
export function setHostSession({ lang, lockLang = false, participantId = '' } = {}) {
  if (lang !== undefined) state.lang = lang
  state.hostLocks = { lang: !!lockLang }
  state.hostParticipantId = participantId || ''
}

/* Full reset for a NEW participant: captures, results, participant meta and the
   per-session options. Device settings (language, microphone) are kept. */
export function resetSession() {
  resetCaptures()
  Object.assign(state.meta, { participant: '', age: '', sex: 'm', timepoint: '' })
  state.optVowel = false
  state.baseline = null
  state.cppsCal = null
  state.tab = 'pronunciation'
}

/* Reset everything except participant meta (used sparingly). */
export function resetCaptures() {
  state.audio = {}
  state.res = {}
  state.tx = {}
  state.played = {}
  state.busy = false
  state.exported = true
}
