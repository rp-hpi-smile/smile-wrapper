// Plain-DOM render helpers for the shared SMILE components
// (styles in src/styles/smile-components.css). Used by the plain-JS modules;
// the wrapper uses src/components/smile/*.vue and Pronator its React versions.

/** The four steps shown in every module header. */
export const SMILE_STEPS = [
  { key: 'details', label: 'Details' },
  { key: 'setup', label: 'Setup' },
  { key: 'test', label: 'Test' },
  { key: 'result', label: 'Result' },
]

function node(tag, className, text) {
  const n = document.createElement(tag)
  if (className) n.className = className
  if (text !== undefined) n.textContent = text
  return n
}

/**
 * Module header: SMILE mark, module name and the four step chips.
 * @param {{ module: string, active?: string|null, steps?: boolean, note?: string }} opts
 *   active: 'details' | 'setup' | 'test' | 'result' (or null for none)
 *   note: short muted text beside the brand (e.g. an existing subtitle)
 * @returns {HTMLElement}
 */
export function smileHeader({ module, active = null, steps = true, note }) {
  const header = node('header', 'smile-header')
  const brand = node('div', 'smile-header__brand')
  brand.append(
    node('span', 'smile-header__mark', 'SMILE'),
    node('span', 'smile-header__module', module),
  )
  header.append(brand)
  if (note) {
    const aside = node('div', 'smile-header__aside')
    aside.append(node('span', 'smile-header__note', note))
    header.append(aside)
  }
  if (steps) {
    const ol = node('ol', 'smile-header__steps')
    ol.setAttribute('aria-label', 'Progress')
    const activeIndex = SMILE_STEPS.findIndex((s) => s.key === active)
    SMILE_STEPS.forEach((s, i) => {
      const li = node('li', 'smile-header__step')
      if (i === activeIndex) {
        li.classList.add('is-active')
        li.setAttribute('aria-current', 'step')
      } else if (activeIndex >= 0 && i < activeIndex) {
        li.classList.add('is-done')
      }
      li.append(
        node('span', 'smile-header__step-num', String(i + 1).padStart(2, '0')),
        ` ${s.label}`,
      )
      ol.append(li)
    })
    header.append(ol)
  }
  return header
}

/** Text of the New Participant confirmation (combined report and hub). */
export const NEW_PARTICIPANT_CONFIRM = 'Start a new participant? This clears the current session.'

/**
 * Confirmation dialog in the SMILE style (replaces window.confirm). Modal:
 * focus starts on Cancel and stays on the two buttons; Escape or a click on
 * the backdrop cancels.
 * @param {{ message: string, confirmLabel?: string, cancelLabel?: string }} opts
 * @returns {Promise<boolean>} true when the confirm button is pressed
 */
export function smileConfirm({ message, confirmLabel = 'OK', cancelLabel = 'Cancel' }) {
  return new Promise((resolve) => {
    const previous = document.activeElement
    const backdrop = node('div', 'smile-dialog-backdrop')
    const dialog = node('div', 'smile-dialog smile-card')
    dialog.setAttribute('role', 'alertdialog')
    dialog.setAttribute('aria-modal', 'true')
    const text = node('p', 'smile-dialog__message', message)
    text.id = `smile-dialog-msg-${Date.now()}`
    dialog.setAttribute('aria-labelledby', text.id)
    const cancel = node(
      'button',
      'smile-btn smile-btn--secondary smile-dialog__cancel',
      cancelLabel,
    )
    const ok = node('button', 'smile-btn smile-btn--primary smile-dialog__confirm', confirmLabel)
    cancel.type = 'button'
    ok.type = 'button'
    const actions = node('div', 'smile-dialog__actions')
    actions.append(cancel, ok)
    dialog.append(text, actions)
    backdrop.append(dialog)

    const close = (result) => {
      document.removeEventListener('keydown', onKey, true)
      backdrop.remove()
      if (previous && typeof previous.focus === 'function') previous.focus()
      resolve(result)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        close(false)
      } else if (e.key === 'Tab') {
        // Keep focus on the two buttons.
        e.preventDefault()
        ;(document.activeElement === cancel ? ok : cancel).focus()
      }
    }
    cancel.addEventListener('click', () => close(false))
    ok.addEventListener('click', () => close(true))
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close(false)
    })
    document.addEventListener('keydown', onKey, true)
    document.body.append(backdrop)
    cancel.focus()
  })
}

/**
 * Slim amber notice. The full disclaimer stays in the DOM; it is shown on one
 * line until "More" is pressed.
 * @param {{ html: string }} opts existing disclaimer markup (wording unchanged)
 * @returns {HTMLElement}
 */
export function smileNotice({ html }) {
  const box = node('div', 'smile-notice')
  box.setAttribute('role', 'note')
  const body = node('p', 'smile-notice__body')
  body.innerHTML = html
  const more = node('button', 'smile-notice__more', 'More')
  more.type = 'button'
  more.setAttribute('aria-expanded', 'false')
  more.addEventListener('click', () => {
    const open = box.classList.toggle('is-open')
    more.textContent = open ? 'Less' : 'More'
    more.setAttribute('aria-expanded', String(open))
  })
  box.append(body, more)
  return box
}
