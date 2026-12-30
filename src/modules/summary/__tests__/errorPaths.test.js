// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Controllable stubs for the data source and the PDF generator.
const ctl = vi.hoisted(() => ({
  fetchError: null,
  pdfError: null,
  pdfCalls: 0,
}))

vi.mock('../config.js', () => ({
  loadConfig: async () => ({
    app: { timezone: 'UTC', assumedOffsetMinutes: 0, dataSource: { mode: 'stub' } },
    sources: {},
    rules: {},
    aliases: {},
    faRef: {},
  }),
}))
vi.mock('../util/time.js', () => ({ setTimeZone: () => {} }))
vi.mock('../data/sources/index.js', () => ({
  createSource: () => ({
    fetchAll: async () => {
      if (ctl.fetchError) throw ctl.fetchError
      return {}
    },
  }),
}))
vi.mock('../data/pipeline.js', () => ({
  buildDataset: () => ({ cases: [{ combinedId: 'ALICE - 01012026' }] }),
}))
vi.mock('../app/vendorLoad.js', () => ({
  ensureVendors: async () => {},
  teardownVendors: () => {},
}))
vi.mock('../ui/panelCommon.js', () => ({ destroyCharts: () => {} }))
vi.mock('../export/pdf/report.js', () => ({
  generateReport: async () => {
    ctl.pdfCalls++
    if (ctl.pdfError) throw ctl.pdfError
  },
}))

const stub = (name) => () => {
  const el = document.createElement('section')
  el.dataset.panel = name
  return el
}
vi.mock('../ui/identity.js', () => ({ renderIdentity: () => stub('identity')() }))
vi.mock('../ui/statusStrip.js', () => ({ renderStrip: () => stub('strip')() }))
vi.mock('../ui/panelFA.js', () => ({ renderFA: () => stub('FA')() }))
vi.mock('../ui/panelSP.js', () => ({ renderSP: () => stub('SP')() }))
vi.mock('../ui/panelPLR.js', () => ({ renderPLR: () => stub('PLR')() }))
vi.mock('../ui/panelPD.js', () => ({ renderPD: () => stub('PD')() }))

import { init, destroy } from '../app/main.js'

const PID = 'ALICE-01012026'

describe('module error paths and hash behavior', () => {
  let mountEl
  beforeEach(() => {
    ctl.fetchError = null
    ctl.pdfError = null
    ctl.pdfCalls = 0
    mountEl = document.createElement('div')
    document.body.appendChild(mountEl)
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })
  afterEach(() => {
    destroy()
    mountEl.remove()
    vi.restoreAllMocks()
  })

  // Feature: summary-combined-report-import, Property 4
  /** **Validates: Requirements 2.7** */
  it('data-source failure shows the failure reason in the mount element', async () => {
    ctl.fetchError = new Error('sheet unreachable: 503')
    await init(mountEl, { participantId: PID })
    const alert = mountEl.querySelector('[role="alert"]')
    expect(alert).toBeTruthy()
    expect(alert.textContent).toContain('sheet unreachable: 503')
    expect(mountEl.querySelector('[data-panel]')).toBeNull()
  })

  it('data-source failure with a non-Error value still shows its text', async () => {
    ctl.fetchError = 'plain string failure'
    await init(mountEl, { participantId: PID })
    expect(mountEl.textContent).toContain('plain string failure')
  })

  // Feature: summary-combined-report-import, Property 9
  /** **Validates: Requirements 6.4** */
  it('PDF failure shows the reason and re-enables the control', async () => {
    ctl.pdfError = new Error('canvas exploded')
    await init(mountEl, { participantId: PID })
    const btn = mountEl.querySelector('#pdfBtn')
    expect(btn).toBeTruthy()
    btn.click()
    await vi.waitFor(() => expect(ctl.pdfCalls).toBe(1))
    await vi.waitFor(() => expect(btn.disabled).toBe(false))
    const err = mountEl.querySelector('.toast.err')
    expect(err).toBeTruthy()
    expect(err.textContent).toContain('canvas exploded')
    expect(btn.textContent).toBe('PDF')

    // control is usable again
    btn.click()
    await vi.waitFor(() => expect(ctl.pdfCalls).toBe(2))
  })

  it('action bar shows PDF then New Participant, and New Participant calls the host callback', async () => {
    const onNewParticipant = vi.fn()
    await init(mountEl, { participantId: PID, onNewParticipant })
    const bar = mountEl.querySelector('.summary-action-bar')
    expect([...bar.querySelectorAll('button')].map((b) => b.id)).toEqual([
      'pdfBtn',
      'newParticipantBtn',
    ])
    // New Participant asks first (09): Cancel keeps the session.
    bar.querySelector('#newParticipantBtn').click()
    const dlg = document.querySelector('.smile-dialog')
    expect(dlg.textContent).toContain('Start a new participant? This clears the current session.')
    dlg.querySelector('.smile-dialog__cancel').click()
    await vi.waitFor(() => expect(document.querySelector('.smile-dialog')).toBeNull())
    expect(onNewParticipant).not.toHaveBeenCalled()
    // Start new calls the host callback.
    bar.querySelector('#newParticipantBtn').click()
    document.querySelector('.smile-dialog__confirm').click()
    await vi.waitFor(() => expect(onNewParticipant).toHaveBeenCalledTimes(1))
  })

  it('not-found state keeps New Participant but has no PDF button', async () => {
    await init(mountEl, { participantId: 'NOBODY-01012026', onNewParticipant: () => {} })
    expect(mountEl.querySelector('#pdfBtn')).toBeNull()
    expect(mountEl.querySelector('#newParticipantBtn')).toBeTruthy()
  })

  // Feature: summary-combined-report-import, Property 10
  /** **Validates: Requirements 7.3, 7.4** */
  it('leaves location.hash unchanged and adds no hashchange listener', async () => {
    window.location.hash = '#/keep-me'
    const before = window.location.hash
    const winSpy = vi.spyOn(window, 'addEventListener')
    const docSpy = vi.spyOn(document, 'addEventListener')
    const hashListeners = () =>
      [...winSpy.mock.calls, ...docSpy.mock.calls].filter((c) => c[0] === 'hashchange')

    // render
    await init(mountEl, { participantId: PID })
    expect(window.location.hash).toBe(before)

    // successful export
    const btn = mountEl.querySelector('#pdfBtn')
    btn.click()
    await vi.waitFor(() => expect(ctl.pdfCalls).toBe(1))
    await vi.waitFor(() => expect(btn.disabled).toBe(false))
    expect(window.location.hash).toBe(before)

    // failed export
    ctl.pdfError = new Error('boom')
    btn.click()
    await vi.waitFor(() => expect(ctl.pdfCalls).toBe(2))
    await vi.waitFor(() => expect(mountEl.querySelector('.toast.err')).toBeTruthy())
    expect(window.location.hash).toBe(before)

    // data-source error path
    ctl.fetchError = new Error('down')
    const el2 = document.createElement('div')
    await init(el2, { participantId: PID })
    expect(el2.textContent).toContain('down')
    expect(window.location.hash).toBe(before)

    // not-found path
    ctl.fetchError = null
    await init(el2, { participantId: 'NOBODY-01012026' })
    expect(el2.textContent).toContain('No report found')
    expect(window.location.hash).toBe(before)

    expect(hashListeners()).toHaveLength(0)
    window.location.hash = ''
  })
})
