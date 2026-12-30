import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// A device whose camera works but whose LED can't be switched (e.g. iPad).
vi.mock('@/modules/plr/app/capabilities.js', () => ({
  detectCapabilities: () => ({
    secureContext: true,
    hasGetUserMedia: true,
    torchSupported: false,
    speechSupported: false,
    reason: 'LED torch control is not available on this device.',
  }),
}))
vi.mock('@/modules/plr/app/config.js', () => ({
  APP_VERSION: 'test',
  SHEETS_WEBAPP_URL: 'https://sheets.example/exec',
}))
vi.mock('@/modules/plr/app/sheets.js', async (orig) => ({
  ...(await orig()),
  sendToSheets: vi.fn(async () => true),
}))
// Camera / tracking / audio are never started on these screens.
vi.mock('@/modules/plr/app/camera.js', () => ({ CameraController: class {} }))
vi.mock('@/modules/plr/app/facemesh.js', () => ({ FaceMeshTracker: class {} }))
vi.mock('@/modules/plr/app/voice.js', () => ({ Voice: class {} }))
vi.mock('@/modules/plr/app/listen.js', () => ({ WakeListener: class {} }))
vi.mock('@/modules/plr/app/plot.js', () => ({ drawPlot: () => {}, PLOT_COLORS: {} }))

import * as plr from '@/modules/plr/app/main.js'
import { buildSheetRow, sendToSheets } from '@/modules/plr/app/sheets.js'

const PREFILL = {
  participantId: 'Jane Doe - 05012026',
  name: 'Jane Doe',
  age: 34,
  gender: 'female',
}
let container

function mountPlr(prefill = PREFILL) {
  container = document.createElement('div')
  document.body.appendChild(container)
  plr.init(container, prefill)
}
const active = () => container.querySelector('.screen.active')?.id
const button = (text) =>
  Array.from(container.querySelectorAll('.screen.active button')).find(
    (b) => b.textContent.trim() === text,
  )

beforeEach(() => {
  plr.resetSession()
  vi.mocked(sendToSheets).mockClear()
  window.__smileWrapper = { onModuleStatus: vi.fn(), onNextModule: vi.fn() }
})
afterEach(() => {
  plr.destroy()
  container.remove()
  delete window.__smileWrapper
})

describe('Pupil on a device without LED control', () => {
  it('opens on the device card with the brief text', () => {
    mountPlr()
    expect(active()).toBe('screen-device')
    const card = container.querySelector('#screen-device .device-card')
    expect(card.querySelector('h2').textContent).toBe('Pupil test not available on this device')
    expect(card.textContent).toContain(
      'This test needs a device that can switch on its camera light, such as an Android phone. You can skip it now.',
    )
    expect(button('Skip Pupil test').className).toContain('smile-btn--primary')
    expect(button('Run demo').className).toContain('smile-btn--secondary')
  })

  it('"Run demo" opens the screen with both demo options', () => {
    mountPlr()
    button('Run demo').click()
    expect(active()).toBe('screen-intro')
    expect(button('Start demo mode (no stimulus)')).toBeTruthy()
    expect(button('Start external-light demo (hold a torch)')).toBeTruthy()
  })

  it('Skip sends a not_done row, marks the module skipped and moves on', async () => {
    mountPlr()
    button('Skip Pupil test').click()
    await vi.waitFor(() => expect(window.__smileWrapper.onNextModule).toHaveBeenCalledWith('plr'))
    expect(window.__smileWrapper.onModuleStatus).toHaveBeenCalledWith('plr', 'skipped')
    const [url, result] = vi.mocked(sendToSheets).mock.calls[0]
    expect(url).toBe('https://sheets.example/exec')
    expect(result).toMatchObject({
      status: 'not_done',
      reason: 'no_light_control',
      stimulusDelivered: false,
      eyes: { left: null, right: null },
      subject: { name: 'Jane Doe', age: 34, gender: 'female' },
    })
  })

  it('a failed upload keeps the card; the next tap skips without saving', async () => {
    vi.mocked(sendToSheets).mockRejectedValueOnce(new Error('offline'))
    mountPlr()
    button('Skip Pupil test').click()
    await vi.waitFor(() => expect(button('Skip without saving')).toBeTruthy())
    expect(container.querySelector('#screen-device .status-line').textContent).toContain('offline')
    expect(window.__smileWrapper.onNextModule).not.toHaveBeenCalled()
    button('Skip without saving').click()
    await vi.waitFor(() => expect(window.__smileWrapper.onNextModule).toHaveBeenCalledWith('plr'))
    expect(sendToSheets).toHaveBeenCalledTimes(1)
  })
})

describe('Pupil subject details from Intake', () => {
  it('shows a read-only chip instead of the form; "Change" brings the form back', () => {
    mountPlr()
    button('Run demo').click()
    const intro = container.querySelector('#screen-intro')
    expect(intro.querySelector('.subject-summary .smile-chip').textContent).toBe(
      'Jane Doe - 05012026 · 34 y · Female',
    )
    expect(intro.textContent).not.toContain('Subject details')
    button('Change').click()
    expect(intro.querySelector('.subject-summary')).toBeNull()
    expect(intro.textContent).toContain('Subject details')
    expect(intro.querySelector('input.host-locked').value).toBe('Jane Doe - 05012026')
  })

  it('keeps the form when Intake did not give all three', () => {
    mountPlr({ participantId: 'P1', name: 'Jane Doe', age: undefined, gender: 'female' })
    button('Run demo').click()
    const intro = container.querySelector('#screen-intro')
    expect(intro.querySelector('.subject-summary')).toBeNull()
    expect(intro.textContent).toContain('Subject details')
  })
})

describe('Pupil eye capture layout', () => {
  it('status line above the video; check chips and Stop below it', () => {
    mountPlr()
    const s = container.querySelector('#screen-capture')
    const kids = Array.from(s.children)
    const at = (sel) => kids.findIndex((k) => k.matches(sel))
    expect(at('.next-action')).toBeGreaterThan(-1)
    expect(at('.next-action')).toBeLessThan(at('.stage'))
    expect(at('.gate-list')).toBeGreaterThan(at('.stage'))
    expect(at('.capture-controls')).toBeGreaterThan(at('.stage'))
    const stop = s.querySelector('.capture-controls button')
    expect(stop.textContent).toBe('Stop')
    expect(stop.className).toContain('smile-btn--secondary')
    expect(s.querySelector('.ready-hint')).toBeNull()
  })

  it('names the single next action from the existing checks', () => {
    const ok = {
      faceDetected: true,
      oneEyeTargeted: true,
      centered: true,
      open: true,
      inFocus: true,
      pupilFound: true,
    }
    const gating = (checks, gate = {}) => ({
      phase: 'gating',
      targetEye: 'right',
      message: 'm',
      gate,
    })
    const act = (checks, gate) => plr.nextAction(gating(checks, gate), checks, false)
    expect(act({ ...ok, faceDetected: false })).toBe('Bring the face into view - about 30 cm away')
    expect(act({ ...ok, centered: false }, { tooFar: true })).toBe(
      'Move closer - bring your right eye into the circle',
    )
    expect(act({ ...ok, centered: false })).toBe('Bring your right eye into the circle')
    expect(act({ ...ok, open: false })).toBe('Open your eye wider')
    expect(plr.nextAction(gating(ok), ok, true)).toBe('Hold still')
    // Outside positioning the protocol's own message is shown.
    expect(plr.nextAction({ phase: 'measuring', message: 'Measuring…' }, ok, false)).toBe(
      'Measuring…',
    )
  })
})

describe('Pupil Sheet row', () => {
  const EXISTING = [
    'name',
    'age',
    'gender',
    'testTakenAt',
    'createdAt',
    'appVersion',
    'stimulusDelivered',
    'indicator',
    'asymmetryScore',
    'asymmetryThreshold',
    'unreliable',
    'right_baselineMm',
    'right_minMm',
    'right_percentConstriction',
    'right_latencyMs',
    'right_meanVelocity',
    'right_maxVelocity',
    'right_reliable',
    'left_baselineMm',
    'left_minMm',
    'left_percentConstriction',
    'left_latencyMs',
    'left_meanVelocity',
    'left_maxVelocity',
    'left_reliable',
  ]

  it('keeps the existing columns in order and appends status, reason', () => {
    const row = buildSheetRow({
      subject: { name: 'A', age: 30, gender: 'male' },
      eyes: { left: null, right: null },
      asymmetry: { indicator: 'symmetric', score: 3, threshold: 20 },
      quality: { unreliable: false },
      status: 'done',
      reason: '',
    })
    expect(Object.keys(row)).toEqual([...EXISTING, 'status', 'reason'])
    expect(row.status).toBe('done')
    expect(row.unreliable).toBe(false)
  })

  it('a result without status (older code path) is written as done', () => {
    const row = buildSheetRow({
      subject: {},
      eyes: {},
      asymmetry: {},
      quality: { unreliable: true },
    })
    expect(row.status).toBe('done')
    expect(row.reason).toBe('')
  })

  it('a skip row has blank measurements', () => {
    const row = buildSheetRow({
      subject: { name: 'A' },
      eyes: { left: null, right: null },
      asymmetry: {},
      stimulusDelivered: false,
      status: 'not_done',
      reason: 'no_light_control',
    })
    expect(row).toMatchObject({
      indicator: '',
      asymmetryScore: '',
      unreliable: '',
      right_baselineMm: '',
      left_reliable: '',
      status: 'not_done',
      reason: 'no_light_control',
    })
  })
})
