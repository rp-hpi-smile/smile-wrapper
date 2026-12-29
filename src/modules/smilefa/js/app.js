/**
 * SMILE-FA — app.js  (top-level router / orchestrator, T-16)
 *
 * Wires the whole flow: S0 welcome → S1 consent → S2 setup → S3 test →
 * S4 public result → S5 clinician → S6 history. No build step; ES modules.
 *
 * @module app
 */

import { state, showScreen, setParticipant } from './state.js'
import { initI18n, t, getLang, applyTranslations } from './i18n.js'
import { setVoiceLang, setVoiceEnabled, speak, unlockVoice } from './voice.js'
import { loadConfigs } from './config.js'
import { initWelcome } from './ui/welcome.js'
import { SetupController } from './ui/setup.js'
import { TestController } from './ui/test.js'
import { EmotionSampler } from './vision/emotion.js'
import { LiveCharts } from './ui/liveCharts.js'
import { analyzeSession } from './analysis.js'
import { renderPublicResult, renderClinician } from './ui/results.js'
import {
  saveSession,
  listSessions,
  deleteSession,
  deleteAll,
  setBaseline,
  getBaselineId,
  baselineChangeZ,
} from './data/store.js'
import {
  exportJSON,
  exportMetricsCSV,
  exportTimeseriesCSV,
  printReport,
  exportAll,
} from './data/export.js'
import { sendToGoogleSheet } from './data/sheets.js'

/** Shared app context. */
const ctx = {
  cfg: null,
  setup: null,
  test: null,
  emotion: null,
  charts: null,
  lastBuffers: null,
  lastResult: null,
}

async function boot() {
  await initI18n()
  state.lang = getLang()
  setVoiceLang(state.lang)
  try {
    ctx.cfg = await loadConfigs()
  } catch (err) {
    console.error('config load failed', err)
  }

  initWelcome({ onBeginSetup: startSetup })
  wireResultActions()
  showScreen('s0')
  document.documentElement.dataset.smileReady = 'true'
}

/**
 * Vue wrapper entry point.
 *
 * Mounts the smile-fa app into `mountElement` (the <div ref> provided by
 * SmileFaView.vue), shows S0 so the user can select their language, then
 * skips S1 consent (the wrapper already collected participant data via
 * setParticipant()) and goes straight to S2 camera setup on Start.
 *
 * @param {HTMLElement} mountElement - The Vue-provided container element.
 * @param {{ onComplete?: (result: object) => void }} [options]
 */
export async function init(mountElement, options = {}) {
  // Wrapper session id; used as the stored session id instead of a generated UUID.
  if (options.sessionId) state.meta.sessionId = options.sessionId

  // Register the completion callback before boot so wireResultActions picks it up.
  if (typeof options.onComplete === 'function') {
    window.__smileWrapper = { ...window.__smileWrapper, onSmileFaComplete: options.onComplete }
  }

  await initI18n()
  state.lang = getLang()
  setVoiceLang(state.lang)
  try {
    ctx.cfg = await loadConfigs()
  } catch (err) {
    console.error('config load failed', err)
  }

  // Show S0 so the user can pick language. Start → S1 (consent + participant
  // data). Once Task 4 Pinia integration is complete and setParticipant() is
  // called before init(), skipConsent: true can be restored to skip S1.
  initWelcome({ onBeginSetup: startSetup })
  wireResultActions()
  showScreen('s0')
  // Re-apply translations now that the DOM is fully ready.
  applyTranslations()
  mountElement.dataset.smileReady = 'true'
}

// Re-export setParticipant so SmileFaView.vue can import it from a single entry point.
export { setParticipant }

/* ---- S2 setup --------------------------------------------------------- */
async function startSetup() {
  unlockVoice() // synchronous, inside the tap handler (iOS)
  const video = document.getElementById('setup-video')
  if (!ctx.cfg) {
    showCameraError(new Error('Config not loaded — cannot start setup.'))
    return
  }
  try {
    ctx.setup = new SetupController({
      video,
      landmarksCfg: ctx.cfg.landmarks,
      thresholds: ctx.cfg.thresholds,
      onReady: startTest,
    })
    // Reuse the already-loaded face model when repeating the assessment.
    if (ctx.landmarker && ctx.landmarker.instance) ctx.setup.landmarker = ctx.landmarker
    await ctx.setup.start()
    ctx.landmarker = ctx.setup.landmarker
  } catch (err) {
    showCameraError(err)
  }
}

/* ---- S3 test ---------------------------------------------------------- */
async function startTest() {
  // M03: capture test-start timestamp (ISO 8601, device local time + UTC offset).
  state.meta.M03 = localIsoWithOffset()
  showScreen('s3')
  const video = document.getElementById('test-video')
  const overlayCanvas = document.getElementById('test-overlay')

  // Hand the already-running camera + landmarker to the test screen.
  const camera = ctx.setup.camera
  const landmarker = ctx.setup.landmarker
  // Re-point the source at the test video element (camera stream or file src).
  if (camera.stream) {
    video.srcObject = camera.stream
  } else if (ctx.setup.video && ctx.setup.video.src) {
    video.src = ctx.setup.video.src // offline file mode (T-23)
  }
  video.muted = true
  video.playsInline = true
  // Point the CameraSource loop at the test video element from here on.
  camera.video = video
  await video.play().catch(() => {})

  // Emotion + live charts (both optional / degrade gracefully).
  ctx.emotion = new EmotionSampler(video)
  ctx.charts = new LiveCharts({ emotionCanvas: document.getElementById('emotion-chart') })
  ctx.emotion.init() // async, non-blocking
  ctx.charts.init()
  ctx.emotion.onSample = (s) => ctx.charts && ctx.charts.pushEmotion(s)

  ctx.test = new TestController({
    video,
    overlayCanvas,
    camera,
    landmarker,
    cfg: ctx.cfg,
    i18n: { t },
    speak,
    assisted: state.mode === 'assisted',
    onEmotionFrame: ({ now, phase }) => ctx.emotion && ctx.emotion.maybeSample(now, phase || 'P0'),
    onComplete: (buffers) => finishTest(buffers),
  })
  ctx.test.start()
}

/* ---- End of test → analysis → results --------------------------------- */
async function finishTest(buffers) {
  ctx.lastBuffers = buffers

  // C10 baseline z if a baseline + history exist.
  let baselineZ = null
  try {
    const history = await listSessions()
    const baseId = await getBaselineId()
    if (baseId && history.length >= 2) {
      const preliminary = analyzeSession(buffers, ctx.cfg, buildMeta())
      baselineZ = baselineChangeZ(preliminary, history)
    }
  } catch {
    /* history optional */
  }

  const result = analyzeSession(buffers, ctx.cfg, { ...buildMeta(), baselineZ })
  ctx.lastResult = result

  renderPublicResult(result, { bands: ctx.cfg?.thresholds?.composite_index_bands })
  const emotionSummary = ctx.emotion ? ctx.emotion.summary() : null
  ctx.lastEmotion = emotionSummary
  // Pass per-phase buffers so the clinician view can draw time-series charts.
  renderClinician(result, emotionSummary, ctx.lastBuffers)
  showScreen('s4')
  // Results are on screen, so "Repeat test" can now be used.
  setResultNavEnabled(true)

  // Notify the Vue wrapper (if present) that the test is complete.
  window.__smileWrapper?.onSmileFaComplete?.(result)

  // Optional: send the result to a Google Sheet (opt-in via config/integrations.json).
  // Fails silently so it never blocks the result screen.
  // FA-1 (SMILE-CombinedReport): also pass the emotion summary so the per-phase
  // expression % can be written to the separate "Emotions" tab. Results tab unchanged.
  sendToGoogleSheet({ ...result, emotion: emotionSummary }, ctx.cfg)
}

function buildMeta() {
  return {
    sessionId: state.meta.sessionId || null,
    mode: state.mode,
    lang: getLang(),
    m10: state.meta.m10,
    m11: state.meta.m11,
    // Participant identity (name stored locally only; year of birth, not full DOB).
    participantName: state.meta.participantName || '',
    gender: state.meta.gender || null,
    yearOfBirth: state.meta.yearOfBirth ?? null,
    // M03 test-start timestamp (ISO 8601 + local UTC offset); fallback to now.
    M03: state.meta.M03 || localIsoWithOffset(),
    // Off-device data-sharing consent (gates the optional Google Sheets send).
    consentDataShare: !!state.meta.consentDataShare,
  }
}

/**
 * ISO 8601 timestamp in device LOCAL time with the UTC offset suffix
 * (e.g. 2026-09-16T14:03:12+08:00). M03 per the Data Dictionary.
 * @returns {string}
 */
function localIsoWithOffset() {
  const d = new Date()
  const pad = (n) => String(Math.floor(Math.abs(n))).padStart(2, '0')
  const tzMin = -d.getTimezoneOffset() // minutes east of UTC
  const sign = tzMin >= 0 ? '+' : '-'
  const off = `${sign}${pad(tzMin / 60)}:${pad(tzMin % 60)}`
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${off}`
  )
}

/* ---- S4/S5/S6 actions ------------------------------------------------- */
function wireResultActions() {
  const on = (id, fn) => {
    const el = document.getElementById(id)
    if (el) el.addEventListener('click', fn)
  }

  on('btn-repeat', () => resetAssessment())
  on('btn-clinician', () => showScreen('s5'))
  on('btn-clin-back', () => showScreen('s4'))
  on('btn-save-baseline', async () => {
    if (!ctx.lastResult) return
    const id = await saveSession(ctx.lastResult)
    await setBaseline(id)
    alert(t('result.baseline') + ' ✓')
  })

  // Clinician-view exports (operate on the current session result).
  on('btn-export-json', () => ctx.lastResult && exportJSON(ctx.lastResult))
  on('btn-export-csv', () => ctx.lastResult && exportMetricsCSV(ctx.lastResult))
  on('btn-print', () => ctx.lastResult && printReport(ctx.lastResult))

  // History (S6) actions.
  on('btn-export-all', async () => exportAll(await listSessions()))
  on('btn-delete-all', async () => {
    if (confirm(t('s6.deleteAll') + '?')) {
      await deleteAll()
      renderHistory()
    }
  })
}

/* ---- Repeat assessment ------------------------------------------------ */

/**
 * Throw away the finished assessment (buffers, result, charts, rendered
 * results, camera) and return to S0 so the test can be run again from the
 * start. Participant details entered on S1 are kept.
 */
function resetAssessment() {
  // Stop anything still running.
  try {
    if (ctx.setup && ctx.setup._cancelLoop) ctx.setup._cancelLoop()
  } catch {
    /* already stopped */
  }
  if (ctx.setup && ctx.setup.camera) ctx.setup.camera.stop()
  if (ctx.charts) ctx.charts.destroy()

  ctx.setup = null
  ctx.test = null
  ctx.emotion = null
  ctx.charts = null
  ctx.lastBuffers = null
  ctx.lastResult = null
  ctx.lastEmotion = null
  state.result = null
  state.session = null
  delete state.meta.M03

  // Release the video elements (camera stream or offline file).
  for (const id of ['setup-video', 'test-video']) {
    const v = document.getElementById(id)
    if (!v) continue
    v.pause()
    v.srcObject = null
    v.removeAttribute('src')
    v.load()
  }

  // Clear everything rendered for the previous run.
  const clear = (id) => {
    const el = document.getElementById(id)
    if (el) el.replaceChildren()
  }
  ;['key-metrics', 'interpretation', 'face-diagram', 'phase-list'].forEach(clear)
  document.querySelectorAll('.tab-panel').forEach((el) => el.replaceChildren())
  const text = (id, value) => {
    const el = document.getElementById(id)
    if (el) el.textContent = value
  }
  text('indicator-label', '')
  text('public-message', '')
  text('affected-side', '')
  text('score-value', '0')
  text('instruction', '')
  text('countdown-ring', '')
  text('setup-hint', '')
  const pause = document.getElementById('pause-overlay')
  if (pause) pause.hidden = true
  document.getElementById('setup-hint')?.classList.add('is-empty')
  const ring = document.getElementById('score-ring-fill')
  if (ring) ring.style.strokeDashoffset = ''
  const fill = document.getElementById('quality-fill')
  if (fill) fill.style.width = '0%'
  const picto = document.getElementById('pictogram')
  if (picto) picto.removeAttribute('src')
  document
    .querySelectorAll('#gate-checklist li')
    .forEach((li) => li.classList.remove('is-pass', 'is-warn', 'is-fail'))

  // Drop the old controller's click/change listeners by swapping in clones,
  // so the next SetupController is the only one wired to them.
  for (const id of ['btn-begin-test', 'video-file']) {
    const el = document.getElementById(id)
    if (!el) continue
    const fresh = el.cloneNode(true)
    if (id === 'btn-begin-test') fresh.disabled = true
    if (id === 'video-file') fresh.value = ''
    el.replaceWith(fresh)
  }

  setResultNavEnabled(false)
  // The previous result is discarded, so the hub badge goes back to "not done".
  window.__smileWrapper?.onModuleReset?.('smilefa')

  showScreen('s0')
}

/** Enable/disable the result-screen action buttons together. */
function setResultNavEnabled(enabled) {
  for (const id of ['btn-next-test', 'btn-repeat', 'btn-save-baseline']) {
    const el = document.getElementById(id)
    if (el) el.disabled = !enabled
  }
}

/* ---- S6 history ------------------------------------------------------- */
async function renderHistory() {
  const list = document.getElementById('session-list')
  if (!list) return
  const sessions = await listSessions()
  list.innerHTML =
    sessions
      .map(
        (s) =>
          `<li><span>${((s.meta && s.meta.timestamp) || s.savedAt || '').slice(0, 16)}</span>
     <span>${s.composites ? s.composites.C11_indicator : ''}</span></li>`,
      )
      .join('') || `<li>${t('s6.sessions')}: —</li>`
}

/* ---- Errors ----------------------------------------------------------- */
function showCameraError(err) {
  const el = document.getElementById('instruction') || document.body
  const msg = err && err.message ? err.message : String(err)
  console.error('[camera]', err)
  const banner = document.createElement('div')
  banner.className = 'emergency-banner'
  banner.style.margin = '16px'
  banner.innerHTML = `<strong>Camera</strong><p>${msg}</p>`
  document.getElementById('s2-setup')?.querySelector('.col--center')?.appendChild(banner)
}

// Pause the protocol if the tab is hidden (design.md §5).
document.addEventListener('visibilitychange', () => {
  if (document.hidden && ctx.test && ctx.test.runner) {
    // The runner naturally pauses when frames stop arriving; nothing to do.
  }
})
