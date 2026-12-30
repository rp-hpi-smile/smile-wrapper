import { describe, it, expect, vi } from 'vitest'
import rules from '../config/status-rules.json'

// Name/timestamp validation needs the full report config; it is not what these
// tests are about, so every row is accepted with an empty record skeleton.
vi.mock('../data/adapters/common.js', async (orig) => {
  const mod = await orig()
  return { ...mod, prepare: ({ test }) => ({ record: { test } }) }
})
import { computeStatus, headline } from '../interpret/status.js'
import { spWordMatch } from '../interpret/wordMatch.js'
import { adaptSpeech } from '../data/adapters/speech.js'

// A Speech record as the adapter builds it; deviation index high enough that a
// scored session would be "flagged".
function spRec(extra = {}) {
  return {
    test: 'SP',
    data: {
      deviationIndex: 90,
      paramsMissing: false,
      script: 'The park is far from the blue school.',
      transcripts: { read: 'The park is far from the blue school.', free: '' },
      language: 'en',
      ...extra,
    },
  }
}

describe('combined report: Speech sessions not scored by the Speech module', () => {
  it('a scored session is judged on its deviation index as before', () => {
    expect(computeStatus(spRec(), rules).status).toBe('flagged')
    expect(headline(spRec(), {})).toBe('Deviation index 90/100')
  })

  it('a draft-language session is grey ("unable"), not flagged, with the reason', () => {
    const rec = spRec({ language: 'my', scoreStatus: 'not_scored', scoreReason: 'draft_language' })
    expect(computeStatus(rec, rules)).toEqual({
      status: 'unable',
      reason: 'Not scored - language not validated',
      label: 'Not scored',
    })
    expect(headline(rec, {})).toBe('Not scored - language not validated')
  })

  it('a no-transcription session is grey with its own reason', () => {
    const rec = spRec({ scoreStatus: 'not_scored', scoreReason: 'no_transcription' })
    expect(computeStatus(rec, rules).status).toBe('unable')
    expect(computeStatus(rec, rules).reason).toBe('Not scored - no transcription')
  })

  it('omits word match for a not-scored session', () => {
    const cfg = { charLevelLanguages: ['zh', 'yue', 'ja', 'th', 'my'] }
    expect(spWordMatch(spRec({ scoreStatus: 'not_scored' }).data, cfg)).toMatchObject({
      pct: null,
      skipped: true,
    })
    expect(spWordMatch(spRec().data, cfg).skipped).toBeUndefined()
  })

  it('the adapter reads the new trailing scoreStatus / reason columns (absent on older rows)', () => {
    const base = {
      participant: 'TAN MEI LING',
      recordedAt: '2026-12-29T10:00:00Z',
      language: 'my',
      deviationIndex: '80',
      sessionId: 's1',
    }
    const header = Object.keys(base).concat(['scoreStatus', 'reason'])
    const params = {
      header: ['sessionId', 'parameter'],
      rows: [
        { sessionId: 's1', parameter: 'x' },
        { sessionId: 's2', parameter: 'x' },
      ],
    }
    const out = adaptSpeech(
      {
        header,
        rows: [
          { ...base, scoreStatus: 'not_scored', reason: 'draft_language' },
          { ...base, sessionId: 's2' },
        ],
      },
      params,
      {},
    )
    const [notScored, older] = out.records
    expect(notScored.data.scoreStatus).toBe('not_scored')
    expect(notScored.data.scoreReason).toBe('draft_language')
    expect(computeStatus(notScored, rules)).toEqual({
      status: 'unable',
      reason: 'Not scored - language not validated',
      label: 'Not scored',
    })
    // a row from before the columns existed is judged on its deviation index
    expect(older.data.scoreStatus).toBe('')
    expect(computeStatus(older, rules).status).toBe('flagged')
  })
})
