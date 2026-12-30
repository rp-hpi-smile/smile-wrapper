import { describe, it, expect, vi } from 'vitest'
import rules from '../config/status-rules.json'
import { computeStatus, confidenceNote } from '../interpret/status.js'
import { renderStrip } from '../ui/statusStrip.js'

const C = {
  rules,
  sources: { chipLabels: { FA: 'FACE', SP: 'SPEECH', PLR: 'PUPILS', PD: 'ARM' } },
  pdNorms: { classificationLabels: { no_significant_drift: 'No significant drift' } },
}

vi.mock('../interpret/synthesis.js', () => ({ synthesise: () => ({ sentence: '', suffix: '' }) }))

const fa = { test: 'FA', data: { composites: { indicator: 'green', FAI: 10, pattern: '' }, q17: 90 } }
const sp = (extra = {}) => ({ test: 'SP', data: { deviationIndex: 90, paramsMissing: false, ...extra } })
const plr = (extra = {}) => ({
  test: 'PLR',
  data: { indicator: 'symmetric', unreliable: false, stimulusDelivered: true, anisocoriaMm: null, ...extra },
})
const pd = (extra = {}) => ({
  test: 'PD',
  data: { classification: 'no_significant_drift', quality: 'good', norms: {}, analysis: { belowMin: false }, ...extra },
})

function withStatus(rec) {
  const s = computeStatus(rec, rules)
  return { ...rec, status: s.status, statusReason: s.reason, statusLabel: s.label }
}

describe('combined report: confidence notes under the cards (09)', () => {
  it('Speech not scored: grey "Not scored" with a note per reason', () => {
    const a = sp({ scoreStatus: 'not_scored', scoreReason: 'no_transcription' })
    const b = sp({ scoreStatus: 'not_scored', scoreReason: 'draft_language' })
    expect(computeStatus(a, rules)).toMatchObject({ status: 'unable', label: 'Not scored' })
    expect(confidenceNote(a)).toBe('No transcription')
    expect(confidenceNote(b)).toBe('Language not validated')
    expect(confidenceNote(sp())).toBeNull()
  })

  it('Pupil not done: grey "Not done" with "Device cannot control light"', () => {
    const r = plr({ runStatus: 'not_done', runReason: 'no_light_control' })
    expect(computeStatus(r, rules)).toMatchObject({ status: 'unable', label: 'Not done' })
    expect(confidenceNote(r)).toBe('Device cannot control light')
    expect(confidenceNote(plr())).toBeNull()
  })

  it('Pronator: note on a frame-rate warning or low quality; status unchanged', () => {
    const slow = pd({ analysis: { belowMin: true } })
    expect(confidenceNote(slow)).toBe('Low frame rate - repeat advised')
    expect(computeStatus(slow, rules).status).toBe(computeStatus(pd(), rules).status)
    expect(confidenceNote(pd({ quality: 'low' }))).toBe('Low frame rate - repeat advised')
    expect(confidenceNote(pd())).toBeNull()
  })

  it('the cards show the notes and never mark not-scored / not-done as flagged', () => {
    const c = {
      selected: {
        FA: withStatus(fa),
        PD: withStatus(pd({ analysis: { belowMin: true } })),
        SP: withStatus(sp({ scoreStatus: 'not_scored', scoreReason: 'draft_language' })),
        PLR: withStatus(plr({ runStatus: 'not_done', runReason: 'no_light_control' })),
      },
    }
    const strip = renderStrip(c, C, () => {})
    const chips = [...strip.querySelectorAll('.chip')]
    const speech = chips.find((x) => x.textContent.includes('SPEECH'))
    const pupil = chips.find((x) => x.textContent.includes('PUPILS'))
    const arm = chips.find((x) => x.textContent.includes('ARM'))
    expect(speech.className).toBe('chip unable')
    expect(speech.querySelector('.s').textContent).toContain('Not scored')
    expect(speech.querySelector('.n').textContent).toBe('Language not validated')
    expect(pupil.className).toBe('chip unable')
    expect(pupil.querySelector('.s').textContent).toContain('Not done')
    expect(pupil.querySelector('.n').textContent).toBe('Device cannot control light')
    expect(arm.querySelector('.n').textContent).toBe('Low frame rate - repeat advised')
    // Grey cards drop the repeated headline; Arm keeps its finding.
    expect(speech.querySelector('.h')).toBeNull()
    expect(pupil.querySelector('.h')).toBeNull()
    expect(arm.querySelector('.h').textContent).toBe('No significant drift')
    expect(speech.getAttribute('aria-label')).toContain('Not scored - language not validated')
    expect(chips.find((x) => x.textContent.includes('FACE')).querySelector('.n')).toBeNull()
    expect(strip.querySelectorAll('.chip.flagged')).toHaveLength(0)
  })
})
