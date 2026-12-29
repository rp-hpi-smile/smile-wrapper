import { describe, it, expect } from 'vitest'
import { phaseFromMessage, SESSION_LANGUAGES, languageLabel } from '../session.js'
import { SUPPORTED } from '@/modules/smilefa/js/i18n.js'
import { SCRIPTS } from '@/modules/speech/src/data/scripts.js'

describe('SESSION_LANGUAGES', () => {
  it('lists only languages both Face and Speech support', () => {
    for (const { code } of SESSION_LANGUAGES) {
      expect(SUPPORTED).toContain(code)
      expect(SCRIPTS[code]).toBeTruthy()
    }
  })

  it('labels known codes and passes unknown ones through', () => {
    expect(languageLabel('ms')).toBe('Bahasa Melayu')
    expect(languageLabel('xx')).toBe('xx')
  })
})

describe('phaseFromMessage', () => {
  const msg = (data, extra = {}) => ({
    data,
    origin: window.location.origin,
    source: window,
    ...extra,
  })

  it('accepts smile:phase messages from this window', () => {
    for (const phase of ['setup', 'capture', 'result']) {
      expect(phaseFromMessage(msg({ type: 'smile:phase', phase }))).toBe(phase)
    }
  })

  it('ignores other origins, other windows, other types and unknown phases', () => {
    const ok = { type: 'smile:phase', phase: 'capture' }
    expect(phaseFromMessage(msg(ok, { origin: 'https://evil.example' }))).toBeNull()
    expect(phaseFromMessage(msg(ok, { source: {} }))).toBeNull()
    expect(phaseFromMessage(msg({ type: 'other', phase: 'capture' }))).toBeNull()
    expect(phaseFromMessage(msg({ type: 'smile:phase', phase: 'boom' }))).toBeNull()
    expect(phaseFromMessage(msg(null))).toBeNull()
  })
})
