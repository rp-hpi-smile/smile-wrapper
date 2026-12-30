/* ==========================================================================
   Whether a session gets an overall score, and why not.

   A session is NOT scored (no deviation-index verdict, no word match) when:
     - its reading script is one of the added draft scripts that still need a
       native-speaking clinician's sign-off ('draft_language'), or
     - no transcription was produced for either task ('no_transcription').
   Acoustic measurements are computed, shown and saved exactly as before; only
   the headline verdict and the word match are withheld. The status travels
   with the exported data (meta.scoreStatus / meta.reason) so the combined
   report does not count a not-scored session as flagged.
   ========================================================================== */

/* The added draft scripts (session setup: "Added - draft scripts, native check
   required"). English, Mandarin, Malay and Tamil are scored. */
export const NOT_SCORED_LANGS = ['yue', 'ja', 'ko', 'th', 'my', 'nan']

export const NOT_SCORED_TEXT = {
  draft_language: 'Not scored - language not validated',
  no_transcription: 'Not scored - no transcription',
}

/**
 * @param {string} lang SCRIPTS key
 * @param {Record<string,string>} [tx] transcripts by task id
 * @returns {{scoreStatus:'scored'|'not_scored', reason:''|'draft_language'|'no_transcription'}}
 */
export function scoreStatus(lang, tx) {
  if (NOT_SCORED_LANGS.includes(lang)) return { scoreStatus: 'not_scored', reason: 'draft_language' }
  const t = tx || {}
  const any = ['read', 'free'].some((id) => String(t[id] || '').trim() !== '')
  if (!any) return { scoreStatus: 'not_scored', reason: 'no_transcription' }
  return { scoreStatus: 'scored', reason: '' }
}
