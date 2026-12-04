import { describe, it, expect, vi, beforeEach } from 'vitest'
import fc from 'fast-check'

// Shared dataset the stubbed pipeline returns; each property run reassigns it.
const pipeline = vi.hoisted(() => ({ cases: [] }))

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
  createSource: () => ({ fetchAll: async () => ({}) }),
}))
vi.mock('../data/pipeline.js', () => ({
  buildDataset: () => ({ cases: pipeline.cases }),
}))
vi.mock('../app/vendorLoad.js', () => ({
  ensureVendors: async () => {},
  teardownVendors: () => {},
}))
vi.mock('../ui/panelCommon.js', () => ({ destroyCharts: () => {} }))
vi.mock('../ui/toast.js', () => ({
  toast: () => {},
  setToastMount: () => {},
  clearToastHost: () => {},
}))

const stub = (name) => (c) => {
  const el = document.createElement('section')
  el.dataset.panel = name
  el.dataset.caseId = c.combinedId
  return el
}
vi.mock('../ui/identity.js', () => ({ renderIdentity: (c) => stub('identity')(c) }))
vi.mock('../ui/statusStrip.js', () => ({ renderStrip: (c) => stub('strip')(c) }))
vi.mock('../ui/panelFA.js', () => ({ renderFA: (c) => stub('FA')(c) }))
vi.mock('../ui/panelSP.js', () => ({ renderSP: (c) => stub('SP')(c) }))
vi.mock('../ui/panelPLR.js', () => ({ renderPLR: (c) => stub('PLR')(c) }))
vi.mock('../ui/panelPD.js', () => ({ renderPD: (c) => stub('PD')(c) }))

import { init, destroy } from '../app/main.js'

const PANELS = ['identity', 'strip', 'FA', 'SP', 'PLR', 'PD']

// Names: letters with single inner spaces (no digits), as in Combined Report case IDs.
const name = fc
  .array(fc.constantFrom(...'ABCDEFGHIJKLMNOPQRSTUVWXYZ '.split('')), {
    minLength: 1,
    maxLength: 12,
  })
  .map((cs) => cs.join('').replace(/\s+/g, ' ').trim())
  .filter((s) => s.length > 0)
const date = fc.stringMatching(/^\d{8}$/)
const caseId = fc.tuple(name, date).map(([n, d]) => ({ name: n, date: d, id: `${n} - ${d}` }))
const sep = fc.constantFrom('-', ' - ', ' -', '- ')

// Unique cases, plus a chosen index (or -1) and a separator style for the participant ID.
const scenario = fc
  .tuple(fc.uniqueArray(caseId, { selector: (c) => c.id, minLength: 0, maxLength: 6 }), caseId, sep)
  .chain(([cases, other, s]) =>
    fc.record({
      cases: fc.constant(cases),
      other: fc.constant(other),
      sep: fc.constant(s),
      pick: fc.integer({ min: -1, max: cases.length - 1 }),
    }),
  )

describe('Property 2: matching case selection', () => {
  let mountEl
  beforeEach(() => {
    destroy()
    mountEl = document.createElement('div')
    document.body.appendChild(mountEl)
  })

  /**
   * **Validates: Requirements 2.2, 2.4, 2.5**
   */
  it('renders all panels for the matching case, otherwise only a not-found message', async () => {
    await fc.assert(
      fc.asyncProperty(scenario, fc.boolean(), async ({ cases, other, sep: s, pick }, lower) => {
        pipeline.cases = cases.map((c) => ({ combinedId: c.id }))
        const target = pick >= 0 ? cases[pick] : other
        const matches = cases.some((c) => c.id === target.id)
        // Intake names are typed in any case; sheet-derived case IDs are uppercase.
        const participantId = `${lower ? target.name.toLowerCase() : target.name}${s}${target.date}`

        const el = document.createElement('div')
        await init(el, { participantId })
        const panels = [...el.querySelectorAll('[data-panel]')]

        if (matches) {
          expect(panels.map((p) => p.dataset.panel).sort()).toEqual([...PANELS].sort())
          expect(panels.every((p) => p.dataset.caseId === target.id)).toBe(true)
          expect(el.textContent).not.toMatch(/No report found/)
        } else {
          expect(panels).toHaveLength(0)
          expect(el.textContent).toContain('No report found')
        }
        destroy()
      }),
      { numRuns: 100 },
    )
    mountEl.remove()
  })
})
