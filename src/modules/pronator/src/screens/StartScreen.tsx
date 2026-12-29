import { useState, useCallback, useMemo } from 'react'
import type {
  AppEvent,
  ParticipantGender,
  ParticipantInfo,
  ParticipantPrefill,
} from '../types/index'
import type { SpeechSystem } from '../audio/SpeechSystem'
import { PdHeader } from '../components/PdHeader'
import { SmileNotice } from '../components/SmileNotice'
import './StartScreen.css'

/**
 * StartScreen — the Welcome screen and the Participant Information screen
 * combined into one page.
 *
 * Details are pre-filled from the SMILE wrapper's Intake (still editable); the
 * participant only ticks the declaration and presses Start. Submitting
 * dispatches the same PARTICIPANT_INFO_SUBMITTED event (with the same
 * ParticipantInfo payload, incl. testDateTime captured at submit) that the old
 * ParticipantInfoScreen sent, so everything downstream is unchanged.
 */

interface StartScreenProps {
  dispatch: React.Dispatch<AppEvent>
  /** Pre-fill from the host app (the declaration is never pre-filled). */
  initial?: ParticipantPrefill
  /** Receives the participant details before the event is dispatched. */
  onParticipant?: (participant: ParticipantInfo) => void
  /** Unlocked on the Start tap so later spoken instructions play on iPad Safari. */
  speechSystem?: SpeechSystem | null
}

const GENDER_OPTIONS: { value: ParticipantGender; label: string }[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'other', label: 'Other' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
]

const MIN_AGE = 1
const MAX_AGE = 120

const STEPS = [
  'Confirm your details and the declaration',
  'Allow camera access and face the camera so your head and both arms are in view',
  'Hold both arms straight forward, palms up — the app calibrates your starting position',
  'Close your eyes when instructed — the 30-second test begins',
  'Spoken cues tell you the time remaining while the camera observes arm movement',
  'Open your eyes at the completion tone and view your screening observation',
]

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return ''
  const first = parts[0]![0] ?? ''
  const last = parts.length > 1 ? (parts[parts.length - 1]![0] ?? '') : ''
  return (first + last).toUpperCase()
}

export function StartScreen({ dispatch, initial, onParticipant, speechSystem }: StartScreenProps) {
  const [name, setName] = useState(initial?.name ?? '')
  const [gender, setGender] = useState<ParticipantGender | ''>(initial?.gender ?? '')
  const [age, setAge] = useState(initial?.age !== undefined ? String(initial.age) : '')
  const [declarationAccepted, setDeclarationAccepted] = useState(false)

  const prefilled = Boolean(initial?.name || initial?.gender || initial?.age !== undefined)
  // Host participant ID is shown read-only; `name` stays the recorded value.
  const hostId = initial?.participantId

  const trimmedName = name.trim()
  const ageNumber = Number.parseInt(age, 10)
  const ageValid =
    age.trim() !== '' && Number.isFinite(ageNumber) && ageNumber >= MIN_AGE && ageNumber <= MAX_AGE
  const nameValid = trimmedName.length >= 1
  const genderValid = gender !== ''
  const formValid = nameValid && genderValid && ageValid && declarationAccepted

  const missing = useMemo(() => {
    const m: string[] = []
    if (!nameValid) m.push('name')
    if (!genderValid) m.push('gender')
    if (!ageValid) m.push(`age ${MIN_AGE}–${MAX_AGE}`)
    if (!declarationAccepted) m.push('declaration')
    return m
  }, [nameValid, genderValid, ageValid, declarationAccepted])

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault()
      if (!formValid || gender === '') return
      // Must run inside the tap: unlocks speech for the next screen on iOS.
      speechSystem?.prime?.()
      const participant: ParticipantInfo = {
        name: trimmedName,
        gender,
        age: ageNumber,
        declarationAccepted: true,
        // Capture the exact moment the test session begins.
        testDateTime: new Date().toISOString(),
      }
      onParticipant?.(participant)
      dispatch({ type: 'PARTICIPANT_INFO_SUBMITTED', participant })
    },
    [formValid, gender, trimmedName, ageNumber, onParticipant, dispatch, speechSystem],
  )

  return (
    <form
      className="pd-start"
      role="region"
      aria-label="Pronator drift — details and declaration"
      onSubmit={handleSubmit}
      noValidate
    >
      <PdHeader step={0} />

      <div className="pd-start__grid">
        {/* 01 Participant */}
        <section
          className={`pd-card smile-card pd-start__details${nameValid && genderValid && ageValid ? ' is-complete' : ''}`}
        >
          <h1 className="pd-card__title">
            <span>01</span> Participant
            {prefilled && (
              <span
                className="pd-card__title-aside pd-start__badge"
                title="Pre-filled from intake"
                aria-label="Pre-filled from intake"
              >
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M3 8.5l3.2 3L13 4.5" />
                </svg>
              </span>
            )}
          </h1>

          <div className="pd-start__id">
            <div className="pd-start__avatar" aria-hidden="true">
              {initialsOf(name) || (
                <svg viewBox="0 0 24 24">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" />
                </svg>
              )}
            </div>
            <div className="pd-start__fields">
              <label className="pd-field pd-field--name">
                <span className="pd-field__label">{hostId ? 'Participant ID' : 'Full name'}</span>
                <input
                  id="participant-name"
                  className={hostId ? 'pd-input pd-input--host' : 'pd-input'}
                  type="text"
                  value={hostId ?? name}
                  readOnly={Boolean(hostId)}
                  onChange={(e) => {
                    if (!hostId) setName(e.target.value)
                  }}
                  autoComplete="name"
                  aria-required="true"
                  aria-invalid={!nameValid}
                  placeholder="e.g. Alex Tan"
                />
              </label>
              <label className="pd-field pd-field--age">
                <span className="pd-field__label">Age</span>
                <input
                  id="participant-age"
                  className="pd-input"
                  type="number"
                  inputMode="numeric"
                  min={MIN_AGE}
                  max={MAX_AGE}
                  step={1}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  aria-required="true"
                  aria-invalid={!ageValid}
                  placeholder="—"
                />
              </label>
            </div>
          </div>

          <fieldset className="pd-field pd-field--gender">
            <legend className="pd-field__label">Gender</legend>
            <div className="pd-seg" role="radiogroup" aria-label="Gender">
              {GENDER_OPTIONS.map((opt) => (
                <label key={opt.value} className={gender === opt.value ? 'is-on' : undefined}>
                  <input
                    type="radio"
                    name="participant-gender"
                    value={opt.value}
                    checked={gender === opt.value}
                    onChange={() => setGender(opt.value)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="pd-start__how">
            <span className="pd-field__label">How it works</span>
            <ol className="pd-start__steps">
              {STEPS.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
          </div>
        </section>

        {/* 02 Declaration + start */}
        <section
          className={`pd-card smile-card pd-start__consent${declarationAccepted ? ' is-complete' : ''}`}
        >
          <h2 className="pd-card__title">
            <span>02</span> Declaration
          </h2>

          <p className="pd-start__lede">
            <strong>Pronator drift screener</strong> — a camera-based, guided 30-second upper-limb
            movement screening.
          </p>

          <label className={`pd-start__tile${declarationAccepted ? ' is-on' : ''}`}>
            <input
              type="checkbox"
              checked={declarationAccepted}
              onChange={(e) => setDeclarationAccepted(e.target.checked)}
              aria-required="true"
            />
            <span className="pd-start__tick" aria-hidden="true">
              <svg viewBox="0 0 16 16">
                <path d="M3 8.5l3.2 3L13 4.5" />
              </svg>
            </span>
            <span className="pd-start__tile-text">
              I confirm that the details are accurate, that I am taking this screening voluntarily,
              and I understand this tool is a research prototype and screening aid —{' '}
              <strong>not a medical device</strong> and not a substitute for examination by a
              qualified clinician. I consent to my details and screening results being recorded for
              this session.
            </span>
          </label>

          <SmileNotice>
            This tool does not provide medical advice, diagnosis, or treatment recommendations. If
            you have concerns about your health, please consult a qualified healthcare provider.
          </SmileNotice>
          <p className="pd-start__note pd-start__note--privacy">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z" />
              <path d="M9 12l2 2 4-4" />
            </svg>
            All processing happens on this device. No video, images or movement data are sent to any
            server. The date and time of the test are recorded when you start.
          </p>

          <div className="pd-start__go">
            <p className={`pd-start__status${formValid ? ' is-ready' : ''}`} aria-live="polite">
              {formValid ? 'Ready — camera setup is next' : `Still needed: ${missing.join(' · ')}`}
            </p>
            <button
              className="pd-btn smile-btn smile-btn--primary"
              type="submit"
              disabled={!formValid}
              aria-disabled={!formValid}
            >
              Start assessment <span aria-hidden="true">→</span>
            </button>
          </div>
        </section>
      </div>
    </form>
  )
}
