import { cleanName } from '../data/normalise/names.js'

/**
 * Convert a participant ID of the form NAME-DDMMYYYY into the canonical
 * combined-report case ID "NAME - DDMMYYYY". The name is cleaned the same way the
 * data pipeline cleans sheet names (NFKC, whitespace collapsed, uppercased), because
 * case IDs are built from those cleaned names. Other input is returned trimmed.
 * @param {string|null|undefined} participantId
 * @returns {string}
 */
export function normalizeCaseId(participantId) {
  const raw = String(participantId || '').trim()
  const m = /^(.*?)\s*-\s*(\d{8})$/.exec(raw)
  return m ? `${cleanName(m[1])} - ${m[2]}` : raw
}
