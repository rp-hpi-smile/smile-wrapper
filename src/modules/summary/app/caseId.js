/**
 * Convert a participant ID of the form NAME-DDMMYYYY into the canonical
 * combined-report case ID "NAME - DDMMYYYY". Other input is returned trimmed.
 * @param {string|null|undefined} participantId
 * @returns {string}
 */
export function normalizeCaseId(participantId) {
  const raw = String(participantId || '').trim()
  const m = /^(.*?)\s*-\s*(\d{8})$/.exec(raw)
  return m ? `${m[1].trim()} - ${m[2]}` : raw
}
