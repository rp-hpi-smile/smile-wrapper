import { describe, it, expect } from 'vitest'
import { normalizeCaseId } from '../app/caseId.js'

// Validates: Requirements 2.3
describe('normalizeCaseId', () => {
  it('converts NAME-DDMMYYYY to "NAME - DDMMYYYY"', () => {
    expect(normalizeCaseId('YU XI-04112026')).toBe('YU XI - 04112026')
  })

  it('leaves an already-canonical ID unchanged', () => {
    expect(normalizeCaseId('YU XI - 04112026')).toBe('YU XI - 04112026')
  })

  it('handles a name containing a hyphen', () => {
    expect(normalizeCaseId('MARY-ANN LEE-04112026')).toBe('MARY-ANN LEE - 04112026')
  })

  it('returns empty string for empty, null, or undefined input', () => {
    expect(normalizeCaseId('')).toBe('')
    expect(normalizeCaseId(null)).toBe('')
    expect(normalizeCaseId(undefined)).toBe('')
  })
})
