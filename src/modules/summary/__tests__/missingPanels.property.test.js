// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import fc from 'fast-check'
import app from '../config/app.config.json'
import sources from '../config/sources.json'
import rules from '../config/status-rules.json'
import tp from '../config/talking-points.json'
import refs from '../config/references.json'
import aliases from '../config/aliases.json'
import faRef from '../config/reference/fa-metrics.json'
import faThr from '../config/reference/fa-thresholds.json'
import spRef from '../config/reference/sp-reference.json'
import slur from '../config/reference/sp-slur.json'
import plrCtx from '../config/reference/plr-context.json'
import pdNorms from '../config/reference/pd-norms.json'
import { buildDataset } from '../data/pipeline.js'
import { renderIdentity } from '../ui/identity.js'
import { renderStrip } from '../ui/statusStrip.js'
import { renderFA } from '../ui/panelFA.js'
import { renderSP } from '../ui/panelSP.js'
import { renderPLR } from '../ui/panelPLR.js'
import { renderPD } from '../ui/panelPD.js'

const C = {
  app,
  sources,
  rules,
  tp,
  refs,
  faRef,
  faThr,
  spRef,
  slur,
  plrCtx,
  pdNorms,
  aliases: aliases.aliases || {},
}

const TESTS = ['FA', 'SP', 'PLR', 'PD']
const RENDER = { FA: renderFA, SP: renderSP, PLR: renderPLR, PD: renderPD }

/** Build a real complete case through the retained pipeline, from minimal raw rows. */
function buildFullCase() {
  const name = 'TEST PERSON'
  const day = '2026-11-27'
  const T = {
    FA: {
      header: [],
      rows: [
        {
          participant_name: name,
          M03_timestamp: `${day}T01:00:00Z`,
          C11_indicator: 'green',
          Q17_quality: '90',
        },
      ],
    },
    SPS: {
      header: [],
      rows: [
        {
          participant: name,
          recordedAt: `${day}T01:10:00Z`,
          sessionId: 's1',
          deviationIndex: '10',
        },
      ],
    },
    SPP: {
      header: [],
      rows: [{ sessionId: 's1', parameter: 'fcr', value: '0.9', flag: 'ok', task: 'read' }],
    },
    PLR: {
      header: [],
      rows: [
        {
          name,
          testTakenAt: `${day}T01:20:00Z`,
          appVersion: '1.0.0',
          indicator: 'symmetric',
          unreliable: 'FALSE',
          stimulusDelivered: 'TRUE',
        },
      ],
    },
    PD: {
      header: [],
      rows: [
        {
          'Participant Name': name,
          'Test Date/Time': `${day}T01:30:00Z`,
          'Overall Classification': 'no_significant_drift',
          Quality: 'good',
        },
      ],
    },
  }
  const ds = buildDataset(
    { tables: T, status: {} },
    {
      cfg: C.app,
      rules: C.rules,
      aliases: C.aliases,
      faRef: C.faRef,
      now: Date.parse('2026-12-03T04:00:00Z'),
    },
  )
  return ds.cases[0]
}

/** Clone the case and add optional detail (series, traces, emotions) so stripping it is a real change. */
function enrich(cs) {
  const c = { ...cs, selected: { ...cs.selected } }
  for (const t of TESTS) {
    c.selected[t] = { ...cs.selected[t], data: structuredClone(cs.selected[t].data) }
  }
  const series = { t: [0, 1, 2], L: {}, R: {} }
  for (const p of C.pdNorms.seriesPanels || []) {
    series.L[p.key] = [0.1, 0.2, 0.3]
    series.R[p.key] = [0.1, 0.2, 0.3]
  }
  c.selected.PD.data.series = series
  for (const side of ['left', 'right']) {
    c.selected.PLR.data.eyes[side].trace = [
      [0, 4],
      [1, 3],
      [2, 3.5],
    ]
  }
  c.selected.FA.data.phaseEmotion = { P5: { happy: 0.8, neutral: 0.2 } }
  return c
}

/** Strip optional detail inside a record's data. All four records stay present. */
const STRIP = {
  FA: (d) => {
    d.phaseEmotion = null
  },
  SP: (d) => {
    d.params = []
    d.paramsMissing = true
  },
  PLR: (d) => {
    d.eyes.left.trace = null
    d.eyes.right.trace = null
  },
  PD: (d) => {
    d.series = null
  },
}

/** Text the panel shows when that detail is absent. */
const NOTE = {
  FA: 'Expression data not captured',
  SP: 'Parameter rows not found',
  PLR: 'Time-series not captured',
  PD: 'Time-series not captured',
}

function stripDetail(cs, stripped) {
  const c = enrich(cs)
  for (const t of stripped) STRIP[t](c.selected[t].data)
  return c
}

// Detail notes live in the panel body, which is only shown when expanded (09).
const ui = { expanded: true, onExpand: () => {} }

describe('missing panel data', () => {
  let full
  const realRaf = globalThis.requestAnimationFrame
  beforeAll(() => {
    // chart drawing needs a real canvas; panels only schedule it, so skip the callbacks
    globalThis.requestAnimationFrame = vi.fn(() => 0)
    full = buildFullCase()
  })
  afterAll(() => {
    globalThis.requestAnimationFrame = realRaf
  })

  it('fixture case is complete and renders all four panels', () => {
    expect(full).toBeTruthy()
    for (const t of TESTS) expect(RENDER[t](full, C, ui).id).toBe(`panel-${t}`)
  })

  // Feature: summary-combined-report-import, Property 8
  /**
   * **Validates: Requirements 5.2**
   * Requirement 5.2 is read as missing detail inside a record: all four records exist,
   * but optional fields (series, traces, emotions, parameter rows) are absent.
   */
  it('renders every panel with its missing-detail presentation when detail is stripped', () => {
    const strippedSets = fc.subarray(TESTS, { minLength: 1, maxLength: 4 })
    fc.assert(
      fc.property(strippedSets, (stripped) => {
        const cs = stripDetail(full, stripped)
        const wrap = document.createElement('div')
        for (const t of TESTS) {
          const el = RENDER[t](cs, C, ui)
          expect(el).toBeInstanceOf(HTMLElement)
          expect(el.tagName).toBe('SECTION')
          expect(el.id).toBe(`panel-${t}`)
          if (stripped.includes(t)) expect(el.textContent).toContain(NOTE[t])
          else expect(el.textContent).not.toContain(NOTE[t])
          wrap.appendChild(el)
        }
        expect(wrap.querySelectorAll('section.panel')).toHaveLength(TESTS.length)
        expect(renderIdentity(cs, C)).toBeInstanceOf(HTMLElement)
        expect(renderStrip(cs, C, () => {})).toBeInstanceOf(HTMLElement)
      }),
      { numRuns: 100 },
    )
  })
})
