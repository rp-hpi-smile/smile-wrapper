import { useState, type ReactNode } from 'react'

/**
 * Shared slim notice (React version of .smile-notice from the wrapper's
 * src/styles/smile-components.css). The full text stays in the DOM and is
 * shown on one line until "More" is pressed.
 */
export function SmileNotice({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className={`smile-notice${open ? ' is-open' : ''}`} role="note">
      <p className="smile-notice__body">{children}</p>
      <button
        type="button"
        className="smile-notice__more"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? 'Less' : 'More'}
      </button>
    </div>
  )
}
