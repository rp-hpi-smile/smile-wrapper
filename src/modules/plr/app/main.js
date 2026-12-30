import { detectCapabilities } from './capabilities.js'
import { CameraController } from './camera.js'
import { FaceMeshTracker } from './facemesh.js'
import { ProtocolEngine } from './protocol.js'
import { Voice } from './voice.js'
import { computeAsymmetry } from './metrics.js'
import { drawPlot, PLOT_COLORS } from './plot.js'
import { exportCSV, exportJSON } from './export.js'
import { sendToSheets } from './sheets.js'
import { el, disclaimerBanner } from './ui.js'
import { smileHeader } from '../../../styles/smileComponents.js'
import { WakeListener } from './listen.js'
import { APP_VERSION, SHEETS_WEBAPP_URL } from './config.js'
import { smileColor } from '../../../styles/smileTokens.js'

let app = null

const caps = detectCapabilities()

const config = {
  order: ['right', 'left'],
  repeats: 1,
  baselineMs: 1000,
  stimulusMs: 2500,
  redilationMs: 2000,
  asymmetryThreshold: 20, // conservative, UNVALIDATED default
  voice: caps.speechSupported,
  demoMode: false,
  // External hand-held torch mode: operator shines a real light on cue. The
  // app owns timing but the stimulus is UNCONTROLLED (quality caveat).
  externalLight: false,
  // Operator triggers the measurement window (tap / voice) instead of the app
  // auto-starting when the gate is ready. Auto-enabled with externalLight.
  manualStart: false,
}

// --- runtime state ---
let camera = null
let tracker = null
let engine = null
let voice = null
let listener = null
let openResult = null
// Bumped on stop/teardown so an in-flight startCapture() knows to bail out.
let captureToken = 0
const eyeResults = { left: null, right: null }

// Subject/demographic details collected before a screening. These are stored
// on-device only and included in the exported session record. Purely optional
// identifying fields — they do not affect any measurement or the CV pipeline.
const subject = {
  name: '',
  age: '',
  gender: '',
  // ISO-8601 timestamp captured when the operator actually starts the test.
  testTakenAt: '',
}

// ---------- Brand header ----------
// Shared SMILE header; step = the chip lit on this screen.
function brand(step) {
  return smileHeader({
    module: 'Pupil',
    active: step,
    note: 'Screening & teaching demo — not a diagnostic device',
  })
}

function screen(id) {
  return el('div', { class: 'screen', id: `screen-${id}` })
}

function show(id) {
  ;(app ?? document).querySelectorAll('.screen').forEach((s) => s.classList.remove('active'))
  ;(app ?? document).querySelector(`#screen-${id}`)?.classList.add('active')
  // Tell the host app (SMILE wrapper hub) the phase so it can fold its side menu.
  const phase = id === 'capture' ? 'capture' : id === 'results' ? 'result' : 'setup'
  const step = { device: 'details', intro: 'details', settings: 'setup', capture: 'test', results: 'result' }[id] ?? null
  window.postMessage({ type: 'smile:phase', phase, step }, window.location.origin)
}

// ================= DEVICE CHECK SCREEN =================
// Camera works but the LED can't be switched (e.g. iPad): no real measurement
// is possible, so the module opens on one card offering Skip or a demo.
function lightUncontrolled() {
  return caps.secureContext && caps.hasGetUserMedia && !caps.torchSupported
}

function buildDevice() {
  const s = screen('device')
  s.appendChild(brand('details'))
  const status = el('p', { class: 'status-line', role: 'status' })
  const skipBtn = el(
    'button',
    { class: 'btn smile-btn smile-btn--primary', onclick: () => void skipTest(skipBtn, status) },
    ['Skip Pupil test'],
  )
  const demoBtn = el(
    'button',
    { class: 'btn smile-btn smile-btn--secondary', onclick: () => show('intro') },
    ['Run demo'],
  )
  s.appendChild(
    el('div', { class: 'card smile-card device-card' }, [
      el('h2', {}, ['Pupil test not available on this device']),
      el('p', {}, [
        'This test needs a device that can switch on its camera light, such as an Android phone. You can skip it now.',
      ]),
      skipBtn,
      demoBtn,
      status,
    ]),
  )
  return s
}

// Skipped session: subject details, no measurements, status not_done. Sent to
// the Sheet like a finished run so the combined report shows "Not done".
function buildSkipResult() {
  return {
    createdAt: new Date().toISOString(),
    appVersion: APP_VERSION,
    subject: {
      name: subject.name.trim(),
      age: subject.age === '' ? null : Number(subject.age),
      gender: subject.gender,
      testTakenAt: null,
    },
    config: { ...config },
    device: {
      userAgent: navigator.userAgent,
      torchSupported: false,
      secureContext: caps.secureContext,
    },
    eyes: { left: null, right: null },
    asymmetry: {},
    stimulusDelivered: false,
    status: 'not_done',
    reason: 'no_light_control',
  }
}

// After a failed upload a second tap skips without saving, so an offline
// operator is never stuck on this card.
let skipSaveFailed = false

async function skipTest(btn, statusEl) {
  if (SHEETS_WEBAPP_URL && !skipSaveFailed) {
    btn.disabled = true
    statusEl.textContent = 'Saving to Google Sheets…'
    try {
      await sendToSheets(SHEETS_WEBAPP_URL, buildSkipResult())
    } catch (err) {
      skipSaveFailed = true
      btn.disabled = false
      btn.textContent = 'Skip without saving'
      statusEl.textContent =
        'Could not save to Google Sheets: ' +
        (err?.message ?? 'network error') +
        '. Tap again to skip without saving.'
      return
    }
  }
  window.__smileWrapper?.onModuleStatus?.('plr', 'skipped')
  window.__smileWrapper?.onNextModule?.('plr')
}

// ================= INTRO SCREEN =================
function buildIntro() {
  const s = screen('intro')
  s.appendChild(brand('details'))
  s.appendChild(disclaimerBanner())

  const capCard = el('div', { class: 'card smile-card' }, [
    el('h2', {}, ['Device capabilities']),
    capBadge('Secure context (HTTPS)', caps.secureContext),
    capBadge('Camera (getUserMedia)', caps.hasGetUserMedia),
    capBadge('LED torch control', caps.torchSupported),
    capBadge('Voice guidance', caps.speechSupported),
  ])
  const info = el('div', { class: 'card smile-card' }, [
    el('h2', {}, ['How it works']),
    el('p', { class: 'muted' }, [
      "The operator holds the phone and points the REAR camera and LED at the patient's eyes. Voice guidance says which eye to hold on. The app verifies the eye is centered, open, and in focus, then fires the LED and measures the pupil light reflex for each eye. It reports per-eye values and a neutral symmetric / asymmetric indicator.",
    ]),
  ])
  const subjectCard = hostSubjectComplete() ? buildSubjectChip() : buildSubjectCard()

  const actions = el('div', { class: 'pad' })

  if (!caps.secureContext || !caps.hasGetUserMedia) {
    actions.appendChild(
      el('div', { class: 'card smile-card' }, [
        el('p', {}, [caps.reason]),
        el('p', { class: 'muted' }, [
          'Open this page over HTTPS on a phone (for example the GitHub Pages URL) to enable the camera.',
        ]),
      ]),
    )
  } else if (!caps.torchSupported) {
    actions.appendChild(
      el('div', { class: 'card smile-card' }, [
        el('p', {}, [caps.reason]),
        el('p', { class: 'muted' }, [
          'Without LED control there is no controlled light stimulus, so a real PLR measurement cannot be performed. You can run a clearly-labeled demo (no stimulus) to see the workflow, or use an Android Chrome device with torch support for a real screening.',
        ]),
      ]),
    )
    actions.appendChild(
      el(
        'button',
        {
          class: 'btn smile-btn smile-btn--secondary',
          onclick: () => {
            config.demoMode = true
            config.externalLight = false
            config.manualStart = false
            void startCapture()
          },
        },
        ['Start demo mode (no stimulus)'],
      ),
    )
    actions.appendChild(
      el('div', { class: 'card smile-card' }, [
        el('p', { class: 'muted' }, [
          "External-light demo: hold a small torch in your other hand. The app tells you exactly when to shine it and when to switch it off, and measures the pupil response. This is an UNCONTROLLED manual stimulus (a quality caveat) — not the same as the phone's own LED and not pupillometer-grade.",
        ]),
      ]),
    )
    actions.appendChild(
      el(
        'button',
        {
          class: 'btn smile-btn smile-btn--secondary',
          onclick: () => {
            config.demoMode = true
            config.externalLight = true
            config.manualStart = true
            // Longer baseline so the spoken "3, 2, 1" countdown fits and the
            // operator has time to ready the hand-held torch.
            config.baselineMs = 3500
            void startCapture()
          },
        },
        ['Start external-light demo (hold a torch)'],
      ),
    )
  } else {
    actions.appendChild(
      el(
        'button',
        {
          class: 'btn smile-btn smile-btn--primary',
          onclick: () => {
            config.demoMode = false
            void startCapture()
          },
        },
        ['Start screening'],
      ),
    )
  }

  actions.appendChild(
    el('button', { class: 'btn smile-btn smile-btn--secondary', onclick: () => show('settings') }, [
      'Protocol settings',
    ]),
  )

  s.appendChild(cols([capCard, info], [subjectCard, actions]))
  return s
}

// Two-column wrapper. In portrait and on narrow screens the wrappers use
// `display: contents`, so children lay out exactly as if unwrapped. In wide
// landscape the CSS turns them into a two-column grid.
function cols(left, right) {
  return el('div', { class: 'cols' }, [
    el('div', { class: 'col' }, left),
    el('div', { class: 'col' }, right),
  ])
}

function capBadge(label, ok) {
  return el('div', { class: 'field' }, [
    el('label', {}, [label]),
    el('span', { class: `smile-chip smile-chip--${ok ? 'ok' : 'caution'}` }, [ok ? 'available' : 'unavailable']),
  ])
}

// ---------- Subject details form ----------
// Optional demographic fields recorded alongside the screening. Stored on-device
// and included in the JSON/CSV export. They never influence the measurement.
// Participant ID supplied by the host app, shown instead of the name field.
let hostParticipantId = ''
// True when the host app supplied name, age and gender (Intake).
let hostPrefilled = false

const GENDER_LABELS = {
  female: 'Female',
  male: 'Male',
  other: 'Other',
  prefer_not_to_say: 'Prefer not to say',
}

function hostSubjectComplete() {
  return hostPrefilled && subject.name.trim() !== '' && subject.age !== '' && subject.gender !== ''
}

// Intake already set the subject details: one read-only chip instead of the
// form. "Change" swaps the full form in, in the same place.
function buildSubjectChip() {
  const who = hostParticipantId || subject.name.trim()
  const text = [who, `${subject.age} y`, GENDER_LABELS[subject.gender] ?? subject.gender].join(' · ')
  const wrap = el('div', { class: 'subject-summary' })
  wrap.appendChild(el('span', { class: 'subject-summary__label' }, ['Subject']))
  wrap.appendChild(el('span', { class: 'smile-chip smile-chip--info', title: 'Set in Intake' }, [text]))
  wrap.appendChild(
    el(
      'button',
      { type: 'button', class: 'host-change', onclick: () => wrap.replaceWith(buildSubjectCard()) },
      ['Change'],
    ),
  )
  return wrap
}

function buildSubjectCard() {
  const card = el('div', { class: 'card smile-card' }, [
    el('h2', {}, ['Subject details']),
    el('p', { class: 'muted' }, [
      'Optional. Recorded on-device with this session and included in the export. Leave blank to keep the session anonymous.',
    ]),
  ])

  // With a host session (SMILE wrapper Intake) the participant ID is shown
  // read-only; subject.name keeps the full name that is recorded and exported.
  const nameInput = hostParticipantId
    ? el('input', { type: 'text', autocomplete: 'off', value: hostParticipantId })
    : el('input', {
        type: 'text',
        placeholder: 'Full name',
        autocomplete: 'off',
        value: subject.name,
        oninput: (e) => (subject.name = e.target.value),
      })
  if (hostParticipantId) {
    nameInput.readOnly = true
    nameInput.classList.add('host-locked')
  }
  card.appendChild(field(hostParticipantId ? 'Participant ID' : 'Name', nameInput))

  const ageInput = el('input', {
    type: 'number',
    placeholder: 'Years',
    min: '0',
    max: '120',
    value: subject.age,
    oninput: (e) => (subject.age = e.target.value),
  })
  card.appendChild(field('Age', ageInput))

  const genderSel = el('select', {
    onchange: (e) => (subject.gender = e.target.value),
  })
  const genderOptions = [
    ['', 'Select…'],
    ['female', 'Female'],
    ['male', 'Male'],
    ['other', 'Other'],
    ['prefer_not_to_say', 'Prefer not to say'],
  ]
  for (const [value, label] of genderOptions) {
    const opt = el('option', { value }, [label])
    if (subject.gender === value) opt.setAttribute('selected', 'selected')
    genderSel.appendChild(opt)
  }
  card.appendChild(field('Gender', genderSel))

  return card
}

// ================= SETTINGS SCREEN =================
function buildSettings() {
  const s = screen('settings')
  s.appendChild(brand('setup'))

  const card = el('div', { class: 'card smile-card' }, [el('h2', {}, ['Protocol'])])

  const orderSel = el('select', {
    onchange: (e) => {
      const v = e.target.value
      config.order = v === 'left-first' ? ['left', 'right'] : ['right', 'left']
    },
  })
  orderSel.appendChild(el('option', { value: 'right-first' }, ['Right, then left']))
  orderSel.appendChild(el('option', { value: 'left-first' }, ['Left, then right']))
  card.appendChild(field('Eye order', orderSel))

  card.appendChild(
    field(
      'Repeats per eye',
      numberInput(config.repeats, 1, 5, (v) => (config.repeats = v)),
    ),
  )
  card.appendChild(
    field(
      'Baseline dark (ms)',
      numberInput(config.baselineMs, 300, 3000, (v) => (config.baselineMs = v)),
    ),
  )
  card.appendChild(
    field(
      'LED on (ms)',
      numberInput(config.stimulusMs, 1000, 4000, (v) => (config.stimulusMs = v)),
    ),
  )
  card.appendChild(
    field(
      'Redilation (ms)',
      numberInput(config.redilationMs, 500, 5000, (v) => (config.redilationMs = v)),
    ),
  )

  const voiceChk = el('input', {
    type: 'checkbox',
    ...(config.voice ? { checked: 'checked' } : {}),
    onchange: (e) => (config.voice = e.target.checked),
  })
  card.appendChild(field('Voice guidance', voiceChk))

  const thrCard = el('div', { class: 'card smile-card' }, [
    el('h2', {}, ['Asymmetry threshold']),
    el('p', { class: 'muted' }, [
      'Unvalidated screening threshold. This is NOT a clinically validated cutoff and no such cutoff is implied. Higher = less sensitive. Adjust with care; the default is conservative.',
    ]),
  ])
  const thrVal = el('span', { class: 'smile-chip smile-chip--info' }, [String(config.asymmetryThreshold)])
  const thrRange = el('input', {
    type: 'range',
    min: '5',
    max: '60',
    step: '1',
    value: String(config.asymmetryThreshold),
    oninput: (e) => {
      config.asymmetryThreshold = Number(e.target.value)
      thrVal.textContent = String(config.asymmetryThreshold)
    },
  })
  thrCard.appendChild(
    el('div', { class: 'field' }, [
      el('label', {}, ['Composite score threshold']),
      el('div', {}, [thrRange, thrVal]),
    ]),
  )
  const donePad = el('div', { class: 'pad' }, [
    el('button', { class: 'btn smile-btn smile-btn--primary', onclick: () => show('intro') }, ['Done']),
  ])
  s.appendChild(cols([card], [thrCard, donePad]))
  return s
}

function field(label, control) {
  return el('div', { class: 'field' }, [el('label', {}, [label]), control])
}

function numberInput(value, min, max, onChange) {
  return el('input', {
    type: 'number',
    value: String(value),
    min: String(min),
    max: String(max),
    onchange: (e) => {
      let v = Number(e.target.value)
      v = Math.max(min, Math.min(max, v))
      e.target.value = String(v)
      onChange(v)
    },
  })
}

// ================= CAPTURE SCREEN =================
let videoEl
let overlayEl
let cueEl
let statusEl
let readyEl
let gateListEl
let torchLiveEl
let captureNowBtn

function buildCapture() {
  const s = screen('capture')
  s.appendChild(brand('test'))

  // One large line above the video: the single next action (07).
  cueEl = el('div', { class: 'next-action', role: 'status', 'aria-live': 'polite' }, ['Preparing…'])
  s.appendChild(cueEl)

  const stage = el('div', { class: 'stage smile-camera-stage' })
  videoEl = el('video', { autoplay: 'true', playsinline: 'true', muted: 'true' })
  overlayEl = el('canvas', { class: 'overlay' })
  stage.appendChild(videoEl)
  stage.appendChild(overlayEl)

  torchLiveEl = el('div', { class: 'torch-live' }, ['LED off'])
  stage.appendChild(torchLiveEl)

  const hud = el('div', { class: 'hud' })
  stage.appendChild(hud)

  // Check chips: a small row below the video.
  gateListEl = el('div', { class: 'gate-list' })

  readyEl = el('div', { class: 'ready-indicator' }, [
    el('span', { class: 'light' }),
    el('span', {}, ['Not ready']),
  ])
  stage.appendChild(readyEl)

  const captureBtns = []
  if (config.manualStart) {
    captureNowBtn = el(
      'button',
      { class: 'btn smile-btn smile-btn--primary', onclick: () => engine?.requestTrigger() },
      ['Capture now'],
    )
    captureBtns.push(captureNowBtn)
  }
  captureBtns.push(
    el('button', { class: 'btn smile-btn smile-btn--secondary', onclick: () => abortCapture() }, ['Stop']),
  )
  // Below the video, full width.
  const controls = el('div', { class: 'capture-controls' }, captureBtns)

  s.appendChild(stage)
  s.appendChild(gateListEl)
  s.appendChild(controls)
  s.appendChild(disclaimerBanner())
  statusEl = el('div', { class: 'status-line' }, [''])
  s.appendChild(statusEl)

  return s
}

async function startCapture() {
  show('capture')
  // Stamp when the operator actually started this test (device local clock, UTC ISO).
  subject.testTakenAt = new Date().toISOString()
  cueEl.textContent = 'Requesting camera…'
  eyeResults.left = null
  eyeResults.right = null

  // Release anything left from a previous run before opening the camera again
  // (Android Chrome cannot open a camera that is still held).
  camera?.stop()
  tracker?.close()
  tracker = null

  const token = ++captureToken
  const cam = new CameraController()
  camera = cam
  voice = new Voice(config.voice)

  try {
    openResult = await cam.open()
  } catch (err) {
    if (token !== captureToken) return
    cueEl.textContent = 'Camera error'
    statusEl.textContent =
      'Could not access the rear camera: ' + (err?.name ? `${err.name}: ` : '') + err.message
    return
  }

  // Stopped or torn down while the camera was opening: release it.
  if (token !== captureToken) {
    cam.stop()
    return
  }

  videoEl.srcObject = openResult.stream
  await videoEl.play().catch(() => undefined)

  if (!openResult.torchSupported && !config.demoMode) {
    statusEl.textContent =
      'Torch control unavailable on this stream — switching to labeled demo mode (no controlled stimulus).'
    config.demoMode = true
  }

  cueEl.textContent = 'Loading eye model…'
  tracker = new FaceMeshTracker()
  try {
    await tracker.init()
    if (token !== captureToken) return
  } catch (err) {
    if (token !== captureToken) return
    cueEl.textContent = 'Model error'
    statusEl.textContent = 'Failed to load the face/iris model: ' + err.message
    return
  }

  const modeNote = config.demoMode
    ? 'DEMO MODE — no real light stimulus is delivered; values are illustrative only.'
    : openResult.exposureLocked
      ? 'Exposure locked.'
      : 'Exposure NOT locked (quality caveat).'
  statusEl.textContent = modeNote

  engine = new ProtocolEngine(camera, tracker, videoEl, voice, config, {
    onState: renderProtocolState,
    onFrame: drawOverlay,
    onEyeComplete: (side, m) => {
      eyeResults[side] = m
    },
    onComplete: () => finishSession(),
  })

  // Voice-activated trigger for hands-busy (external-light) operation.
  if (config.manualStart) {
    listener = new WakeListener(() => engine?.requestTrigger())
    if (listener.isSupported) {
      listener.start()
      statusEl.textContent =
        statusEl.textContent + '  Say \u201cgo\u201d or tap Capture now to start each measurement.'
    } else {
      statusEl.textContent =
        statusEl.textContent +
        '  Voice trigger not supported here — tap Capture now to start each measurement.'
    }
  }

  engine.start()
}

function renderProtocolState(state) {

  const ready = state.gate?.ready ?? false
  readyEl.classList.toggle('ready', ready)
  readyEl.lastChild.textContent = ready ? 'Ready — hold steady' : 'Not ready'

  const on = state.torchOn
  torchLiveEl.classList.toggle('on', on)
  torchLiveEl.textContent = on ? 'LED ON' : 'LED off'

  // In manual/external mode, "Capture now" only works while gating + ready.
  if (captureNowBtn) {
    const armable = state.phase === 'gating' && ready
    captureNowBtn.disabled = !armable
    captureNowBtn.textContent = armable ? 'Capture now' : 'Capture now (align eye first)'
  }

  const c = state.gate?.checks
  const pupil = state.gate?.pupil
  if (c) {
    // Live diagnostics so it's transparent what the CV is measuring.
    const focusTxt = pupil ? ` ${pupil.focus.toFixed(2)}` : ''
    const ratioTxt = pupil && isFinite(pupil.ratio) ? ` ${(pupil.ratio * 100) | 0}%` : ''
    const items = [
      ['Face', c.faceDetected],
      ['Eye', c.oneEyeTargeted],
      ['Centered', c.centered],
      ['Open', c.open],
      [`Focus${focusTxt}`, c.inFocus],
      [`Pupil${ratioTxt}`, c.pupilFound],
    ]
    gateListEl.innerHTML = ''
    for (const [label, pass] of items) {
      gateListEl.appendChild(el('div', { class: `g ${pass ? 'pass' : 'fail'}` }, [label]))
    }
  }

  cueEl.textContent = nextAction(state, c, ready)
}

// The single next action for the status line. While positioning it names the
// first failing check (same checks and priority order as before); otherwise
// it shows the protocol's own message (measuring, LED on, …).
export function nextAction(state, checks, ready) {
  const positioning = state.phase === 'prompt' || state.phase === 'gating'
  if (!positioning || !checks) return state.message
  if (ready) return config.manualStart ? 'Hold still - tap Capture now' : 'Hold still'

  const gate = state.gate
  const eye = state.targetEye ? `your ${state.targetEye} eye` : 'the eye'
  if (!checks.faceDetected) return 'Bring the face into view - about 30 cm away'
  if (!checks.oneEyeTargeted) return `Aim the camera at ${eye}`
  if (gate?.tooClose) return 'Move back - the whole face must fit in the frame'
  if (gate?.tooFar) return `Move closer - bring ${eye} into the circle`
  if (!checks.centered) return `Bring ${eye} into the circle`
  if (!checks.open) return 'Open your eye wider'
  if (!checks.inFocus) return 'Hold still - the eye is not sharp yet'
  if (!checks.pupilFound) return 'Hold still - reduce glare on the eye'
  return 'Hold still'
}

function drawOverlay(f) {
  const w = videoEl.videoWidth
  const h = videoEl.videoHeight
  if (!w || !h) return
  if (overlayEl.width !== w || overlayEl.height !== h) {
    overlayEl.width = w
    overlayEl.height = h
  }
  const ctx = overlayEl.getContext('2d')
  ctx.clearRect(0, 0, w, h)

  ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.16, 0, Math.PI * 2)
  ctx.stroke()

  if (f.iris) {
    ctx.save()
    ctx.strokeStyle = smileColor('cyan')
    ctx.lineWidth = 3
    ctx.shadowColor = smileColor('cyan')
    ctx.shadowBlur = 12
    ctx.beginPath()
    ctx.arc(f.iris.centerPx.x, f.iris.centerPx.y, f.iris.diameterPx / 2, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }
}

function abortCapture() {
  captureToken++
  listener?.stop()
  listener = null
  engine?.stop()
  tracker?.close()
  camera?.stop()
  show('intro')
}

// ================= RESULTS =================
function buildResults() {
  const s = screen('results')
  s.appendChild(brand('result'))
  s.appendChild(disclaimerBanner())
  s.appendChild(el('div', { id: 'results-body' }))
  return s
}

function finishSession() {
  const agg = engine?.getAggregated() ?? { left: null, right: null }
  eyeResults.left = agg.left
  eyeResults.right = agg.right

  listener?.stop()
  listener = null
  tracker?.close()
  camera?.stop()

  const quality = buildQuality()
  const asymmetry = computeAsymmetry(eyeResults.left, eyeResults.right, config)

  const result = {
    createdAt: new Date().toISOString(),
    appVersion: APP_VERSION,
    subject: {
      name: subject.name.trim(),
      age: subject.age === '' ? null : Number(subject.age),
      gender: subject.gender,
      testTakenAt: subject.testTakenAt || null,
    },
    config: { ...config },
    device: {
      userAgent: navigator.userAgent,
      torchSupported: !!openResult?.torchSupported,
      secureContext: caps.secureContext,
    },
    eyes: { left: eyeResults.left, right: eyeResults.right },
    asymmetry,
    quality,
    stimulusDelivered: !config.demoMode && !!openResult?.torchSupported,
    // Appended last (07): a finished run; a skip writes not_done.
    status: 'done',
    reason: '',
  }

  renderResults(result)
  show('results')
}

function buildQuality() {
  const l = eyeResults.left
  const r = eyeResults.right
  const framesDropped = (l?.framesDropped ?? 0) + (r?.framesDropped ?? 0)
  const blinksRetested = (l?.retests ?? 0) + (r?.retests ?? 0)
  const focusVals = [l?.focusConfidence, r?.focusConfidence].filter((v) => typeof v === 'number')
  const focusConfidence = focusVals.length
    ? focusVals.reduce((a, b) => a + b, 0) / focusVals.length
    : 0

  const notes = []
  if (openResult) notes.push(...openResult.notes)
  if (config.externalLight) {
    notes.push(
      'External hand-held light: UNCONTROLLED manual stimulus (operator-timed intensity/onset). Illustrative only — not a controlled-LED measurement.',
    )
  } else if (config.demoMode) {
    notes.push('Demo mode: no controlled light stimulus delivered.')
  }

  const anyEyeUnreliable = (l && !l.reliable) || (r && !r.reliable) || !l || !r
  const unreliable =
    config.demoMode || !!anyEyeUnreliable || focusConfidence < 0.25 || !openResult?.torchSupported

  if (!openResult?.exposureLocked) notes.push('Exposure not locked during capture.')

  return {
    exposureLocked: !!openResult?.exposureLocked,
    whiteBalanceLocked: !!openResult?.whiteBalanceLocked,
    focusLocked: !!openResult?.focusLocked,
    torchControlled: !!openResult?.torchSupported && !config.demoMode,
    framesDropped,
    blinksRetested,
    focusConfidence,
    unreliable,
    notes,
  }
}

// Render subject/demographic details as a two-column table on the results
// screen. Shows a friendly dash for any field left blank.
function buildSubjectTable(result) {
  const subj = result.subject ?? {}
  const genderLabels = {
    female: 'Female',
    male: 'Male',
    other: 'Other',
    prefer_not_to_say: 'Prefer not to say',
  }
  const rows = [
    ['Name', subj.name ? subj.name : '—'],
    ['Age', subj.age === null || subj.age === undefined ? '—' : String(subj.age)],
    ['Gender', subj.gender ? (genderLabels[subj.gender] ?? subj.gender) : '—'],
    ['Test taken at', subj.testTakenAt ? formatTimestamp(subj.testTakenAt) : '—'],
  ]

  const table = el('table', {}, [
    el('thead', {}, [el('tr', {}, [el('th', {}, ['Field']), el('th', {}, ['Value'])])]),
  ])
  const tb = el('tbody')
  for (const [label, value] of rows) {
    tb.appendChild(el('tr', {}, [el('td', {}, [label]), el('td', {}, [value])]))
  }
  table.appendChild(tb)
  return el('div', { class: 'card smile-card' }, [el('h2', {}, ['Subject details']), table])
}

// Human-readable local rendering of an ISO timestamp; falls back to the raw
// string if the browser can't parse it.
function formatTimestamp(iso) {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  return d.toLocaleString()
}

function renderResults(result) {
  const body = (app ?? document).querySelector('#results-body')
  body.innerHTML = ''
  // Demo: no measurement was taken. Indicator, tables and chart go behind
  // "Show details" (07); exports and navigation below stay as they are.
  const target = result.config?.demoMode ? buildDemoCard(body, result) : body

  const ind = result.asymmetry.indicator
  const cls =
    result.quality.unreliable || ind === 'insufficient'
      ? 'invalid'
      : ind === 'asymmetric'
        ? 'asymmetric'
        : 'symmetric'
  const label = result.quality.unreliable
    ? 'Low-quality run — unreliable'
    : ind === 'insufficient'
      ? 'Insufficient data'
      : ind === 'asymmetric'
        ? 'Asymmetric — consider clinical referral'
        : 'Symmetric'
  target.appendChild(
    el('div', { class: `indicator ${cls}` }, [
      label,
      el('div', { class: 'sub' }, [
        result.quality.unreliable
          ? 'This capture did not meet quality criteria and must not be treated as a valid screening result.'
          : 'Neutral screening indicator only. Not a diagnosis.',
      ]),
    ]),
  )

  // Content below the indicator is split into two columns. Order within and
  // across columns matches the original single-column order.
  const resLeft = []
  const resRight = []
  resLeft.push(buildSubjectTable(result))

  const table = el('table', {}, [
    el('thead', {}, [
      el('tr', {}, [
        el('th', {}, ['Metric']),
        el('th', {}, ['Right eye']),
        el('th', {}, ['Left eye']),
      ]),
    ]),
  ])
  const tb = el('tbody')
  const rows = [
    ['Baseline (mm)', (m) => num(m?.baselineMm)],
    ['Min diameter (mm)', (m) => num(m?.minMm)],
    ['% constriction', (m) => num(m?.percentConstriction)],
    ['Latency (ms)', (m) => num(m?.latencyMs, 0)],
    ['Mean velocity (mm/s)', (m) => num(m?.meanVelocity)],
    ['Max velocity (mm/s)', (m) => num(m?.maxVelocity)],
    ['Frames dropped', (m) => (m ? String(m.framesDropped) : '—')],
    ['Retests', (m) => (m ? String(m.retests) : '—')],
    ['Focus conf.', (m) => num(m?.focusConfidence)],
    ['Reliable', (m) => (m ? (m.reliable ? 'yes' : 'no') : '—')],
  ]
  for (const [label, fn] of rows) {
    tb.appendChild(
      el('tr', {}, [
        el('td', {}, [label]),
        el('td', {}, [fn(result.eyes.right)]),
        el('td', {}, [fn(result.eyes.left)]),
      ]),
    )
  }
  table.appendChild(tb)
  resLeft.push(el('div', { class: 'card smile-card' }, [el('h2', {}, ['Per-eye metrics']), table]))

  const a = result.asymmetry
  resRight.push(
    el('div', { class: 'card smile-card' }, [
      el('h2', {}, ['Interocular asymmetry']),
      kv('Δ % constriction (pts)', num(a.constrictionDeltaPct)),
      kv('Δ mean velocity (mm/s)', num(a.velocityDelta)),
      kv('Composite score', num(a.score)),
      kv('Unvalidated threshold', String(a.threshold)),
    ]),
  )

  const plotCard = el('div', { class: 'card smile-card' }, [el('h2', {}, ['Pupil diameter vs time'])])
  const plotWrap = el('div', { class: 'plot-wrap' })
  const canvas = el('canvas', { class: 'plot' })
  plotWrap.appendChild(canvas)
  plotCard.appendChild(plotWrap)
  plotCard.appendChild(
    el('div', { class: 'legend' }, [
      el('span', {}, [
        el('span', { class: 'sw', style: `background:${PLOT_COLORS.right}` }),
        'Right eye',
      ]),
      el('span', {}, [
        el('span', { class: 'sw', style: `background:${PLOT_COLORS.left}` }),
        'Left eye',
      ]),
    ]),
  )
  resRight.push(plotCard)
  requestAnimationFrame(() => drawPlot(canvas, result.eyes.left, result.eyes.right))

  const q = result.quality
  const flags = el('div', { class: 'quality-flags' }, [
    flagBadge('Exposure locked', q.exposureLocked),
    flagBadge('White balance locked', q.whiteBalanceLocked),
    flagBadge('Torch controlled', q.torchControlled),
    badge(`Frames dropped: ${q.framesDropped}`, q.framesDropped > 30 ? 'warn' : 'ok'),
    badge(`Blinks retested: ${q.blinksRetested}`, 'ok'),
    badge(`Focus conf: ${q.focusConfidence.toFixed(2)}`, q.focusConfidence < 0.25 ? 'bad' : 'ok'),
  ])
  const qcard = el('div', { class: 'card smile-card' }, [el('h2', {}, ['Session quality']), flags])
  if (q.notes.length) {
    const ul = el('ul', { class: 'muted' })
    for (const note of Array.from(new Set(q.notes))) {
      ul.appendChild(el('li', {}, [note]))
    }
    qcard.appendChild(ul)
  }
  resRight.push(qcard)
  target.appendChild(cols(resLeft, resRight))

  const exportRow = el('div', { class: 'row' }, [
    el('button', { class: 'btn smile-btn smile-btn--secondary', onclick: () => exportJSON(result) }, ['Export JSON']),
    el('button', { class: 'btn smile-btn smile-btn--secondary', onclick: () => exportCSV(result) }, ['Export CSV']),
  ])

  const actionsPad = el('div', { class: 'pad' }, [exportRow])

  // Automatic upload to a Google Sheet (only when a Web App URL is set). The
  // session is sent as soon as the results render — no button/tap required.
  // A live status line reports progress; a Retry button appears only on failure.
  // Tell the Vue wrapper (if present) so the hub nav can show a status badge.
  window.__smileWrapper?.onModuleStatus?.('plr', SHEETS_WEBAPP_URL ? 'sent' : 'done')

  // Repeat / Next stay disabled until the module status is final: immediately
  // when nothing is sent, otherwise once the Sheets upload has finished.
  const repeatBtn = el('button', { class: 'btn smile-btn smile-btn--secondary', disabled: true, onclick: repeatTest }, [
    'Repeat Test',
  ])
  const nextBtn = el(
    'button',
    {
      class: 'btn smile-btn smile-btn--primary',
      disabled: true,
      onclick: () => window.__smileWrapper?.onNextModule?.('plr'),
    },
    ['Next Test →'],
  )
  const enableNav = () => {
    repeatBtn.disabled = false
    nextBtn.disabled = false
  }

  if (SHEETS_WEBAPP_URL) {
    const sheetStatus = el('div', { class: 'status-line' }, ['Saving to Google Sheets…'])
    actionsPad.appendChild(sheetStatus)
    autoSendToSheets(result, sheetStatus, exportRow).finally(enableNav)
  } else {
    enableNav()
  }

  actionsPad.appendChild(el('div', { class: 'row' }, [repeatBtn, nextBtn]))

  body.appendChild(actionsPad)
}

// Demo summary card; returns the (hidden) container for the full details.
function buildDemoCard(body, result) {
  const details = el('div', { class: 'demo-details', hidden: 'hidden' })
  const toggle = el(
    'button',
    {
      type: 'button',
      class: 'btn smile-btn smile-btn--secondary demo-toggle',
      'aria-expanded': 'false',
      onclick: () => {
        details.hidden = !details.hidden
        toggle.textContent = details.hidden ? 'Show details' : 'Hide details'
        toggle.setAttribute('aria-expanded', String(!details.hidden))
        // The plot was drawn while hidden (zero size): draw it again.
        const canvas = details.querySelector('canvas.plot')
        if (!details.hidden && canvas) drawPlot(canvas, result.eyes.left, result.eyes.right)
      },
    },
    ['Show details'],
  )
  body.appendChild(
    el('div', { class: 'card smile-card demo-card' }, [
      el('h2', {}, ['Demo complete - no measurement taken']),
      el('p', { class: 'muted' }, [
        result.config?.externalLight
          ? 'External-light demo: the hand-held light is not a controlled stimulus, so these values are not a screening result.'
          : 'Demo mode: no light stimulus was delivered, so nothing was measured.',
      ]),
      toggle,
    ]),
  )
  body.appendChild(details)
  return details
}

// Discard the finished run (measurements and the rendered results) and go back
// to the intro screen. Subject details are kept: it is the same participant.
function repeatTest() {
  eyeResults.left = null
  eyeResults.right = null
  openResult = null
  subject.testTakenAt = ''
  ;(app ?? document).querySelector('#results-body')?.replaceChildren()
  // The previous result is discarded, so the hub badge goes back to "not done".
  window.__smileWrapper?.onModuleReset?.('plr')
  show('intro')
}

// Send the finished session to Google Sheets automatically. Called once when
// the results screen renders. On failure it surfaces a Retry button so a
// transient network error doesn't lose the data.
async function autoSendToSheets(result, statusEl, actionRow) {
  try {
    await sendToSheets(SHEETS_WEBAPP_URL, result)
    window.__smileWrapper?.onModuleStatus?.('plr', 'sent')
    statusEl.textContent = 'Saved to Google Sheets. Check the sheet to confirm the new row.'
  } catch (err) {
    window.__smileWrapper?.onModuleStatus?.('plr', 'done')
    statusEl.textContent =
      'Could not save to Google Sheets: ' +
      (err?.message ?? 'network error') +
      '. Your data is not lost — retry or export.'
    if (!actionRow.querySelector('.retry-sheets')) {
      const retry = el(
        'button',
        {
          class: 'btn smile-btn smile-btn--secondary retry-sheets',
          onclick: async (e) => {
            const btn = e.currentTarget
            btn.disabled = true
            statusEl.textContent = 'Retrying…'
            try {
              await sendToSheets(SHEETS_WEBAPP_URL, result)
              statusEl.textContent =
                'Saved to Google Sheets. Check the sheet to confirm the new row.'
              btn.remove()
            } catch (err2) {
              btn.disabled = false
              statusEl.textContent =
                'Still could not save: ' +
                (err2?.message ?? 'network error') +
                '. Check your connection or export instead.'
            }
          },
        },
        ['Retry Google Sheets'],
      )
      actionRow.appendChild(retry)
    }
  }
}

function kv(k, v) {
  return el('div', { class: 'field' }, [el('label', {}, [k]), el('span', {}, [v])])
}

function flagBadge(label, ok) {
  return badge(`${label}: ${ok ? 'yes' : 'no'}`, ok ? 'ok' : 'warn')
}

function badge(text, kind) {
  // Shared chips; amber for quality warnings (red is kept for flagged results).
  return el('span', { class: `smile-chip smile-chip--${kind === 'ok' ? 'ok' : 'caution'}` }, [text])
}

function num(v, dp = 2) {
  if (v === null || v === undefined || !isFinite(v)) return '—'
  return v.toFixed(dp)
}

// ================= BOOT =================
/**
 * Clear the subject details and the last measurements ahead of a new
 * participant. Device settings (config) are kept.
 */
export function resetSession() {
  subject.name = ''
  subject.age = ''
  subject.gender = ''
  subject.testTakenAt = ''
  eyeResults.left = null
  eyeResults.right = null
  openResult = null
}

/**
 * Mount the PLR app into `container`.
 * Called by PlrView.vue after the Vue component has mounted.
 *
 * @param {HTMLElement} container - The host element to render into.
 * @param {{ name?: string, age?: number, gender?: string }} [prefill] - Optional
 *   subject details from the host app. Applied before the form is built so the
 *   fields render pre-filled; they remain editable.
 */
export function init(container, prefill = {}) {
  hostParticipantId = prefill.participantId || ''
  hostPrefilled = prefill.name !== undefined && prefill.age !== undefined && prefill.gender !== undefined
  skipSaveFailed = false
  if (prefill.name !== undefined) subject.name = prefill.name
  if (prefill.age !== undefined) subject.age = String(prefill.age)
  if (prefill.gender !== undefined) subject.gender = prefill.gender

  app = container
  app.appendChild(buildIntro())
  app.appendChild(buildSettings())
  app.appendChild(buildCapture())
  app.appendChild(buildResults())
  if (lightUncontrolled()) {
    app.appendChild(buildDevice())
    show('device')
  } else {
    show('intro')
  }

  window.addEventListener('resize', _onResize)
}

/**
 * Tear down the PLR app: stop the protocol loop, voice trigger, face tracker,
 * torch and camera, and remove the resize listener. Called by PlrView.vue on
 * unmount so nothing keeps running (or holding the camera) after navigation.
 */
export function destroy() {
  captureToken++
  listener?.stop()
  listener = null
  engine?.stop()
  engine = null
  tracker?.close()
  tracker = null
  camera?.stop()
  camera = null
  openResult = null
  window.removeEventListener('resize', _onResize)
  app = null
}

function _onResize() {
  const active = app?.querySelector('#screen-results.active')
  if (!active) return
  const canvas = active.querySelector('canvas.plot')
  if (canvas) drawPlot(canvas, eyeResults.left, eyeResults.right)
}
