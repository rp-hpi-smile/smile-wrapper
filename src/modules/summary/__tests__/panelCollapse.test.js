import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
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
import { renderFA } from '../ui/panelFA.js'
import { renderSP } from '../ui/panelSP.js'
import { renderPLR } from '../ui/panelPLR.js'
import { renderPD } from '../ui/panelPD.js'

const C = { app, sources, rules, tp, refs, faRef, faThr, spRef, slur, plrCtx, pdNorms, aliases: aliases.aliases || {} }
const RENDER = { FA: renderFA, SP: renderSP, PLR: renderPLR, PD: renderPD }

/** Speech not scored, Pupil skipped, Arm with a frame-rate warning. */
function buildCase() {
  const name = 'TEST PERSON'
  const day = '2026-11-27'
  const T = {
    FA: { header: [], rows: [{ participant_name: name, M03_timestamp: `${day}T01:00:00Z`, C11_indicator: 'green', Q17_quality: '90' }] },
    SPS: { header: [], rows: [{ participant: name, recordedAt: `${day}T01:10:00Z`, sessionId: 's1', deviationIndex: '', scoreStatus: 'not_scored', reason: 'no_transcription' }] },
    SPP: { header: [], rows: [{ sessionId: 's1', parameter: 'fcr', value: '0.9', flag: 'ok', task: 'read' }] },
    PLR: { header: [], rows: [{ name, createdAt: `${day}T01:20:00Z`, stimulusDelivered: 'FALSE', status: 'not_done', reason: 'no_light_control' }] },
    PD: { header: [], rows: [{ 'Participant Name': name, 'Test Date/Time': `${day}T01:30:00Z`, 'Overall Classification': 'no_significant_drift', Quality: 'acceptable', 'Frame Rate Below Min': 'TRUE', 'Effective FPS': '6' }] },
  }
  const ds = buildDataset({ tables: T, status: {} }, { cfg: C.app, rules: C.rules, aliases: C.aliases, faRef: C.faRef, now: Date.parse('2026-12-03T04:00:00Z') })
  return ds.cases[0]
}

describe('combined report panels: one line until expanded (09)', () => {
  let cs
  const realRaf = globalThis.requestAnimationFrame
  beforeAll(() => {
    globalThis.requestAnimationFrame = vi.fn(() => 0)
    cs = buildCase()
  })
  afterAll(() => {
    globalThis.requestAnimationFrame = realRaf
  })

  it('collapsed: header, status and one summary line; no KPIs, charts or tables', () => {
    for (const t of Object.keys(RENDER)) {
      const el = RENDER[t](cs, C, { expanded: false, onExpand: () => {} })
      expect(el.id).toBe(`panel-${t}`)
      expect(el.querySelector(`[data-testid=panel-summary-${t}]`)).toBeTruthy()
      expect(el.querySelector('.kpis')).toBeNull()
      expect(el.querySelector('canvas')).toBeNull()
      expect(el.querySelector('table')).toBeNull()
      expect(el.querySelector('button[aria-expanded]').textContent).toBe('Expand')
    }
  })

  it('the summary line carries the confidence note', () => {
    const line = (t) => RENDER[t](cs, C, { expanded: false, onExpand: () => {} }).querySelector('.panel-summary').textContent
    expect(line('SP')).toContain('No transcription')
    expect(line('PLR')).toContain('Device cannot control light')
    expect(line('PD')).toContain('Low frame rate - repeat advised')
  })

  it('expanded: KPIs, charts and detail are shown; Collapse button', () => {
    for (const t of Object.keys(RENDER)) {
      const el = RENDER[t](cs, C, { expanded: true, onExpand: () => {} })
      expect(el.querySelector('.kpis')).toBeTruthy()
      expect(el.querySelector('canvas')).toBeTruthy()
      expect(el.querySelector('.detail')).toBeTruthy()
      expect(el.querySelector('button[aria-expanded]').textContent).toBe('Collapse')
    }
  })

  it('Expand calls back with the panel key', () => {
    const onExpand = vi.fn()
    RENDER.PD(cs, C, { expanded: false, onExpand }).querySelector('button[aria-expanded]').click()
    expect(onExpand).toHaveBeenCalledWith('PD')
  })
})
