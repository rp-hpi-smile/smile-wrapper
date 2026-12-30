import { useEffect, useRef, useState, useCallback } from 'react'
import type { AppEvent, PronatorDriftAssessment } from '../types/index'
import type { SpeechSystem } from '../audio/SpeechSystem'
import './CompletionScreen.css'

// ─── Constants ───────────────────────────────────────────────────────────────

/**
 * The spoken completion message per Requirement 10.1. It is now played on the
 * Results screen, as soon as the result is shown (see ResultsScreen).
 */
export const COMPLETION_MESSAGE =
  'The assessment is complete. You may open your eyes, lower your arms, and relax.'

/** A spinner appears only when the result takes longer than this (ms). */
export const SPINNER_DELAY_MS = 1000

/** How often to check whether the analysis result is ready (ms). */
export const RESULT_POLL_MS = 100

/**
 * Longest wait for the analysis result before showing results anyway (ms).
 * Matches the shortest wait of the previous flow (5 s fallback), so a run whose
 * analysis never stores a result ends exactly as it did before.
 */
export const RESULT_WAIT_MAX_MS = 5000

// ─── Types ───────────────────────────────────────────────────────────────────

interface CompletionScreenProps {
  dispatch: React.Dispatch<AppEvent>
  /**
   * Kept for compatibility; the completion message is spoken on the Results
   * screen now, so this screen does not use it.
   */
  speechSystem?: SpeechSystem
  /** The assessment data to pass with SHOW_RESULTS event */
  assessment?: PronatorDriftAssessment
  /**
   * Optional builder called at the moment results are shown, so the real
   * analysis result (finalized right at the end of the timed assessment) is
   * used rather than a value captured at render time. Preferred over
   * `assessment` when provided.
   */
  buildAssessment?: () => PronatorDriftAssessment
  /**
   * Whether the analysis result is stored and ready to read. When omitted the
   * result is treated as ready immediately.
   */
  isResultReady?: () => boolean
}

// ─── Component ───────────────────────────────────────────────────────────────

/**
 * CompletionScreen
 *
 * Goes straight to the Results screen as soon as the analysis result is ready
 * (the completion message plays there). A spinner is shown only if that takes
 * longer than 1 second. If no result is stored within RESULT_WAIT_MAX_MS the
 * results are shown anyway, built the same way as before.
 *
 * Requirements: 10.1, 10.2, 10.3, 10.4
 */
export function CompletionScreen({
  dispatch,
  assessment,
  buildAssessment,
  isResultReady,
}: CompletionScreenProps) {
  const [showSpinner, setShowSpinner] = useState(false)
  const mountedRef = useRef(true)
  const doneRef = useRef(false)

  /**
   * Dispatches SHOW_RESULTS with the assessment data (once).
   */
  const showResults = useCallback(() => {
    if (!mountedRef.current || doneRef.current) return
    // Prefer the fresh builder (real analysis result finalized at ~30s) over a
    // value captured at render time.
    const finalAssessment = buildAssessment ? buildAssessment() : assessment
    if (finalAssessment) {
      doneRef.current = true
      dispatch({ type: 'SHOW_RESULTS', assessment: finalAssessment })
    }
  }, [dispatch, assessment, buildAssessment])

  useEffect(() => {
    mountedRef.current = true
    doneRef.current = false
    const start = Date.now()
    const ready = () => (isResultReady ? isResultReady() : true)

    if (ready()) {
      showResults()
      return () => {
        mountedRef.current = false
      }
    }

    const spinnerTimer = setTimeout(() => {
      if (mountedRef.current) setShowSpinner(true)
    }, SPINNER_DELAY_MS)

    const poll = setInterval(() => {
      if (ready() || Date.now() - start >= RESULT_WAIT_MAX_MS) {
        clearInterval(poll)
        showResults()
      }
    }, RESULT_POLL_MS)

    return () => {
      mountedRef.current = false
      clearTimeout(spinnerTimer)
      clearInterval(poll)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ─── Render ──────────────────────────────────────────────────────────────

  return (
    <div className="completion-screen" role="region" aria-label="Assessment Complete">
      <div className="completion-screen__content">
        {/* Completion indicator */}
        <div className="completion-screen__icon" aria-hidden="true">
          <svg className="completion-screen__checkmark" viewBox="0 0 52 52" width="64" height="64">
            <circle
              className="completion-screen__checkmark-circle"
              cx="26"
              cy="26"
              r="24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
            <path
              className="completion-screen__checkmark-path"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M14 27l7 7 16-16"
            />
          </svg>
        </div>

        {/* Status heading */}
        <h2 className="completion-screen__heading">Assessment complete</h2>

        {showSpinner && (
          <div className="completion-screen__status" aria-live="polite">
            <div className="completion-screen__spinner" aria-hidden="true" />
            <p className="completion-screen__status-text">Preparing results…</p>
          </div>
        )}
      </div>
    </div>
  )
}
