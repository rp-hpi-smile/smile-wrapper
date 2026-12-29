import './PdShared.css'

const STEPS = ['Details', 'Setup', 'Test', 'Result'] as const

interface PdHeaderProps {
  /** 0-based index of the current step (0 = Details, 1 = Setup, …). */
  step: number
  /** Optional right-hand content (e.g. a live status chip). */
  aside?: React.ReactNode
}

/**
 * Shared SMILE header (React version of .smile-header from the wrapper's
 * src/styles/smile-components.css): SMILE mark, module name and the four
 * step chips, identical to every other SMILE module.
 */
export function PdHeader({ step, aside }: PdHeaderProps) {
  return (
    <header className="smile-header">
      <div className="smile-header__brand">
        <span className="smile-header__mark">SMILE</span>
        <span className="smile-header__module">Pronator Drift</span>
      </div>
      {aside && <div className="smile-header__aside">{aside}</div>}
      <ol className="smile-header__steps" aria-label="Progress">
        {STEPS.map((label, i) => (
          <li key={label}>
            <span
              className={`smile-header__step${i < step ? ' is-done' : i === step ? ' is-active' : ''}`}
              aria-current={i === step ? 'step' : undefined}
            >
              <span className="smile-header__step-num">{String(i + 1).padStart(2, '0')}</span>{' '}
              {label}
            </span>
          </li>
        ))}
      </ol>
    </header>
  )
}
