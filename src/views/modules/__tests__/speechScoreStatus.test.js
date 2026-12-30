import { describe, it, expect, afterEach } from 'vitest'
import { scoreStatus, NOT_SCORED_LANGS, NOT_SCORED_TEXT } from '@/modules/speech/src/app/scoreStatus.js'
import { state } from '@/modules/speech/src/app/state.js'
import { buildPayload } from '@/modules/speech/src/app/export.js'

describe('speech scoreStatus', () => {
  it('scores English, Mandarin, Malay and Tamil when there is a transcript', () => {
    for (const lang of ['en', 'zh', 'ms', 'ta']) {
      expect(scoreStatus(lang, { read: 'the park is far', free: '' })).toEqual({
        scoreStatus: 'scored',
        reason: '',
      })
    }
  })

  it('does not score the six added draft scripts, even with a transcript', () => {
    expect(NOT_SCORED_LANGS).toEqual(['yue', 'ja', 'ko', 'th', 'my', 'nan'])
    for (const lang of NOT_SCORED_LANGS) {
      expect(scoreStatus(lang, { read: 'x', free: 'y' })).toEqual({
        scoreStatus: 'not_scored',
        reason: 'draft_language',
      })
    }
  })

  it('does not score a run with no transcription (any language)', () => {
    for (const tx of [{}, { read: '', free: '   ' }, undefined]) {
      expect(scoreStatus('en', tx)).toEqual({ scoreStatus: 'not_scored', reason: 'no_transcription' })
    }
  })

  it('has a grey-chip label for each reason', () => {
    expect(NOT_SCORED_TEXT.draft_language).toBe('Not scored - language not validated')
    expect(NOT_SCORED_TEXT.no_transcription).toBe('Not scored - no transcription')
  })
})

describe('speech export payload carries the status last', () => {
  const saved = { lang: state.lang, tx: state.tx, res: state.res }
  afterEach(() => Object.assign(state, saved))

  it('Burmese: meta ends with scoreStatus / reason; existing fields unchanged', () => {
    Object.assign(state, { lang: 'my', tx: { read: 'x' }, res: {} })
    const p = buildPayload()
    const keys = Object.keys(p.meta)
    expect(keys.slice(-2)).toEqual(['scoreStatus', 'reason'])
    expect(keys.slice(0, -2)).toEqual([
      'participant', 'age', 'sex', 'language', 'languageName', 'timepoint', 'recordedAt',
      'analysisRate', 'inputRate', 'script', 'modelPlaybacks', 'tool', 'version',
    ])
    expect(p.meta.scoreStatus).toBe('not_scored')
    expect(p.meta.reason).toBe('draft_language')
  })

  it('English with a transcript is scored', () => {
    Object.assign(state, { lang: 'en', tx: { read: 'the park is far' }, res: {} })
    const p = buildPayload()
    expect(p.meta.scoreStatus).toBe('scored')
    expect(p.meta.reason).toBe('')
  })
})
