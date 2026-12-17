import './PdHeader.css'

const STEPS = ['Details', 'Setup', 'Test', 'Result'] as const

interface PdHeaderProps {
  /** 0-based index of the current step (0 = Details, 1 = Setup, …). */
  step: number
  /** Optional right-hand content (e.g. a live status chip). */
  aside?: React.ReactNode
}

/**
 * Compact SMILE header used by the combined Start and Setup screens: brand,
 * module name and a 4-step progress row — the same pattern as the Intake,
 * Face and Speech pages of the SMILE wrapper.
 */
export function PdHeader({ step, aside }: PdHeaderProps) {
  return (
    <header className="pd-head">
      <div className="pd-head__brand">
        <span className="pd-head__mark">SMILE</span>
        <span className="pd-head__sub">Pronator Drift</span>
      </div>
      {aside}
      <ol className="pd-head__steps" aria-label="Progress">
        {STEPS.map((label, i) => (
          <li
            key={label}
            className={i < step ? 'is-done' : i === step ? 'is-on' : undefined}
            aria-current={i === step ? 'step' : undefined}
          >
            <span>{String(i + 1).padStart(2, '0')}</span> {label}
          </li>
        ))}
      </ol>
    </header>
  )
}
