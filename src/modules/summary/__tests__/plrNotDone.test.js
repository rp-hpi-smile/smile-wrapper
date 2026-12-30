import { describe, it, expect, vi } from 'vitest'
import rules from '../config/status-rules.json'

// Name/timestamp validation needs the full report config; it is not what these
// tests are about, so every row is accepted with an empty record skeleton.
vi.mock('../data/adapters/common.js', async (orig) => {
  const mod = await orig()
  return { ...mod, prepare: ({ test }) => ({ record: { test } }) }
})
import { computeStatus, headline } from '../interpret/status.js'
import { adaptPLR } from '../data/adapters/plr.js'
import { statusLabel } from '../ui/statusStrip.js'

const base = {
  name: 'TAN MEI LING',
  createdAt: '2026-12-29T10:00:00Z',
  indicator: 'symmetric',
  asymmetryScore: '3',
  asymmetryThreshold: '20',
  unreliable: 'false',
  stimulusDelivered: 'true',
}
const header = Object.keys(base).concat(['status', 'reason'])

describe('combined report: Pupil skipped on a device without LED control', () => {
  it('reads the trailing status / reason columns; a skip is "Not done"', () => {
    const out = adaptPLR(
      {
        header,
        rows: [
          {
            name: 'TAN MEI LING',
            createdAt: '2026-12-29T10:00:00Z',
            indicator: '',
            asymmetryScore: '',
            asymmetryThreshold: '',
            unreliable: '',
            stimulusDelivered: 'false',
            status: 'not_done',
            reason: 'no_light_control',
          },
          { ...base, status: 'done', reason: '' },
          base, // a row from before the columns existed
        ],
      },
      {},
    )
    const [skipped, done, older] = out.records
    expect(skipped.data.runStatus).toBe('not_done')
    expect(skipped.data.runReason).toBe('no_light_control')
    expect(computeStatus(skipped, rules)).toEqual({
      status: 'unable',
      reason: 'Not done - no light control',
      label: 'Not done',
    })
    expect(headline(skipped, {})).toBe('Not done - no light control')
    // finished runs are judged exactly as before
    expect(computeStatus(done, rules)).toEqual({ status: 'within', reason: 'Source app indicator: symmetric' })
    expect(older.data.runStatus).toBe('')
    expect(computeStatus(older, rules).status).toBe('within')
    expect(computeStatus(older, rules).label).toBeUndefined()
  })

  it('the status label shows "Not done" instead of "Unable to assess"', () => {
    expect(statusLabel('unable', rules, 'Not done').textContent).toBe(`${rules.icons.unable} Not done`)
    expect(statusLabel('unable', rules).textContent).toBe(`${rules.icons.unable} Unable to assess`)
  })
})
