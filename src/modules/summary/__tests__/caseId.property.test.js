import { describe, it, expect } from 'vitest'
import fc from 'fast-check'
import { normalizeCaseId } from '../app/caseId.js'

// Feature: summary-combined-report-import, Property 1
describe('normalizeCaseId properties', () => {
  const letter = fc.constantFrom(
    ...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'.split(''),
  )
  // Letters and inner single spaces; starts and ends with a letter; no digits.
  const name = fc
    .array(fc.oneof(letter, fc.constant(' ')), { minLength: 1, maxLength: 20 })
    .map((cs) => cs.join('').replace(/\s+/g, ' ').trim())
    .filter((s) => s.length > 0)
  const date = fc.stringMatching(/^\d{8}$/)
  const sep = fc.constantFrom('-', ' - ', ' -', '- ')

  /**
   * **Validates: Requirements 2.3**
   */
  it('produces "NAME - DDMMYYYY" for both input forms and is idempotent', () => {
    fc.assert(
      fc.property(name, date, sep, (n, d, s) => {
        const expected = `${n.toUpperCase()} - ${d}`
        const out = normalizeCaseId(`${n}${s}${d}`)
        expect(out).toBe(expected)
        expect(normalizeCaseId(out)).toBe(out)
      }),
      { numRuns: 200 },
    )
  })
})
