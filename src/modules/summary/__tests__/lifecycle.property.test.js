// @vitest-environment jsdom
/**
 * Property tests for the summary module init/destroy lifecycle.
 * Data pipeline, config, sources and panel renderers are mocked; vendorLoad, state,
 * toast and panelCommon (chart tracking) are real.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import fc from 'fast-check'

const h$ = vi.hoisted(() => ({ charts: [], cases: [], chartsPerPanel: 1 }))

vi.mock('../config.js', () => ({
  loadConfig: async () => ({
    app: { timezone: 'UTC', assumedOffsetMinutes: 0, dataSource: { mode: 'mock' } },
    sources: {},
    rules: {},
    aliases: {},
    faRef: {},
  }),
}))
vi.mock('../data/sources/index.js', () => ({
  createSource: () => ({ fetchAll: async () => ({}) }),
}))
vi.mock('../data/pipeline.js', () => ({
  buildDataset: () => ({ cases: h$.cases.map((combinedId) => ({ combinedId })) }),
}))

vi.mock('../ui/identity.js', async () => {
  const { h } = await import('../util/dom.js')
  return { renderIdentity: (c) => h('div', { class: 'identity' }, c.combinedId) }
})
vi.mock('../ui/statusStrip.js', async () => {
  const { h } = await import('../util/dom.js')
  return { renderStrip: () => h('div', { class: 'strip' }) }
})
vi.mock('../ui/panelFA.js', () => ({ renderFA: (c) => fakePanel('FA', c) }))
vi.mock('../ui/panelSP.js', () => ({ renderSP: (c) => fakePanel('SP', c) }))
vi.mock('../ui/panelPLR.js', () => ({ renderPLR: (c) => fakePanel('PLR', c) }))
vi.mock('../ui/panelPD.js', () => ({ renderPD: (c) => fakePanel('PD', c) }))

// Hoisted-safe helper used by the factories above (called lazily at render time).
function fakePanel(name, c) {
  const el = document.createElement('section')
  el.id = `panel-${name}`
  el.textContent = `${name}:${c.combinedId}`
  // Track fake charts through the real panelCommon registry.
  const track = globalThis.__trackChart
  for (let i = 0; i < h$.chartsPerPanel; i++) {
    const chart = {
      destroyed: false,
      destroy() {
        this.destroyed = true
      },
    }
    h$.charts.push(chart)
    track(chart)
  }
  // Create the toast host inside the mount element.
  globalThis.__toast('hello')
  return el
}

import { init, destroy } from '../app/main.js'
import { track } from '../ui/panelCommon.js'
import { toast } from '../ui/toast.js'
import { getState } from '../state.js'

globalThis.__trackChart = track
globalThis.__toast = toast

const idArb = fc.stringMatching(/^[A-Z]{2,6}$/)
const dateArb = fc.stringMatching(/^[0-9]{8}$/)
const scenarioArb = fc.record({
  name: idArb,
  date: dateArb,
  chartsPerPanel: fc.integer({ min: 0, max: 3 }),
})

const pid = (s) => `${s.name}-${s.date}`
const cid = (s) => `${s.name} - ${s.date}`

function setup() {
  const mountEl = document.createElement('div')
  mountEl.id = 'mount'
  document.body.appendChild(mountEl)
  return mountEl
}

describe('summary lifecycle properties', () => {
  beforeEach(() => {
    window.Papa = {}
    window.Chart = { registry: { plugins: { get: () => true } } }
    window.jspdf = { jsPDF: { API: { autoTable: () => {} } } }
  })
  afterEach(() => {
    destroy()
    document.body.replaceChildren()
    h$.charts.length = 0
    h$.cases.length = 0
    h$.chartsPerPanel = 1
  })

  /** Feature: summary-combined-report-import, Property 5: destroy leaves no module state or DOM behind. */
  it('Property 5: destroy empties mountEl, leaves head/body untouched, destroys charts', async () => {
    // **Validates: Requirements 3.2, 3.3, 3.7**
    await fc.assert(
      fc.asyncProperty(scenarioArb, fc.boolean(), async (s, destroyMidFlight) => {
        h$.charts.length = 0
        h$.chartsPerPanel = s.chartsPerPanel
        h$.cases.splice(0, h$.cases.length, cid(s))
        const mountEl = setup()
        const headBefore = document.head.innerHTML
        const bodyBefore = document.body.innerHTML // includes the empty mountEl

        const p = init(mountEl, { participantId: pid(s) })
        if (destroyMidFlight) {
          destroy()
          await p
        } else {
          await p
          expect(mountEl.children.length).toBeGreaterThan(0)
          destroy()
        }

        expect(mountEl.childNodes.length).toBe(0)
        expect(document.head.innerHTML).toBe(headBefore)
        expect(document.body.innerHTML).toBe(bodyBefore)
        expect(document.querySelector('#toasts')).toBeNull()
        expect(h$.charts.every((c) => c.destroyed)).toBe(true)
        const st = getState()
        expect(st.config).toBeNull()
        expect(st.dataset).toBeNull()
        expect(st.caseId).toBeNull()
        expect(st.loading).toBe(false)
        expect(st.expanded).toBeNull()
        mountEl.remove()
      }),
      { numRuns: 30 },
    )
  })

  /** Feature: summary-combined-report-import, Property 6: re-init after destroy gives a fresh render. */
  it('Property 6: init after destroy renders fresh with no stale state', async () => {
    // **Validates: Requirements 3.2, 3.3, 3.7**
    await fc.assert(
      fc.asyncProperty(scenarioArb, scenarioArb, async (a, b) => {
        h$.charts.length = 0
        h$.chartsPerPanel = a.chartsPerPanel
        h$.cases.splice(0, h$.cases.length, cid(a), cid(b))
        const mountEl = setup()

        await init(mountEl, { participantId: pid(a) })
        const firstCharts = [...h$.charts]
        destroy()
        expect(mountEl.childNodes.length).toBe(0)

        h$.chartsPerPanel = b.chartsPerPanel
        await init(mountEl, { participantId: pid(b) })
        const afterReinit = mountEl.innerHTML

        // Old charts are gone; nothing from case A remains in the DOM or state.
        expect(firstCharts.every((c) => c.destroyed)).toBe(true)
        expect(getState().caseId).toBe(cid(b))
        expect(getState().expanded).toBeNull()
        expect(getState().view).toBe('dashboard')
        if (cid(a) !== cid(b)) expect(afterReinit).not.toContain(cid(a))

        // Equivalent to a first-time render of B on a pristine mount.
        destroy()
        const fresh = setup()
        await init(fresh, { participantId: pid(b) })
        expect(fresh.innerHTML).toBe(afterReinit)
        destroy()
        mountEl.remove()
        fresh.remove()
      }),
      { numRuns: 25 },
    )
  })
})
