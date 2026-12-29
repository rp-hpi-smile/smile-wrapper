// Session set-up shared by Intake, the hub and the modules: the language list,
// the module phase message that folds the side menu and the placement card flag.

/**
 * Languages offered in Intake: the ones both language-aware modules support
 * (Face: smilefa js/i18n.js SUPPORTED; Speech: speech data/scripts.js). Speech
 * offers more, which stay available behind its "Change" link.
 */
export const SESSION_LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'zh', label: '中文 Mandarin' },
  { code: 'ms', label: 'Bahasa Melayu' },
  { code: 'ta', label: 'தமிழ் Tamil' },
]

export const DEFAULT_LANGUAGE = 'en'

/** Display label for a language code, or the code itself when unknown. */
export function languageLabel(code) {
  return SESSION_LANGUAGES.find((l) => l.code === code)?.label ?? code ?? ''
}

/** Message type modules post when they change between setup, capture and result. */
export const PHASE_MESSAGE = 'smile:phase'

/**
 * Parse a window message into a module phase, or null when it is not a phase
 * message from this page (other origins and other windows are ignored).
 * @param {MessageEvent} event
 * @returns {'setup'|'capture'|'result'|null}
 */
export function phaseFromMessage(event) {
  if (event.origin !== window.location.origin || event.source !== window) return null
  const d = event.data
  if (!d || d.type !== PHASE_MESSAGE) return null
  return ['setup', 'capture', 'result'].includes(d.phase) ? d.phase : null
}

const STEPS = ['details', 'setup', 'test', 'result']

/**
 * Header step from a module phase message: 'details' | 'setup' | 'test' |
 * 'result', null (no step highlighted), or undefined when the message is not
 * a phase message from this page or carries no step.
 * @param {MessageEvent} event
 */
export function stepFromMessage(event) {
  if (phaseFromMessage(event) === null || !('step' in event.data)) return undefined
  const s = event.data.step
  return STEPS.includes(s) ? s : null
}

const PLACEMENT_KEY = 'smile.placementCard.hidden'

/** True when the operator chose "Don't show again" on the placement card. */
export function placementCardHidden() {
  try {
    return localStorage.getItem(PLACEMENT_KEY) === '1'
  } catch {
    return false
  }
}

export function hidePlacementCard() {
  try {
    localStorage.setItem(PLACEMENT_KEY, '1')
  } catch {
    // Private mode / storage disabled: the card just shows again next time.
  }
}
