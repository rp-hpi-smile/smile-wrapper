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
