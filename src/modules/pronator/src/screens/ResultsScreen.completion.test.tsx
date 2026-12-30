import { describe, it, expect, vi } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { ResultsScreen, LOW_CONFIDENCE_SUFFIX } from './ResultsScreen'
import { COMPLETION_MESSAGE } from './CompletionScreen'
import type { SpeechSystem } from '../audio/SpeechSystem'
import type { PronatorDriftAssessment, QualityRating } from '../types/index'

function speech(opts: { muted?: boolean; unavailable?: boolean } = {}): SpeechSystem {
  return {
    speak: vi.fn(async () => {}),
    cancel: vi.fn(),
    setVolume: vi.fn(),
    setMuted: vi.fn(),
    isMuted: vi.fn(() => opts.muted ?? false),
    isAvailable: vi.fn(() => !(opts.unavailable ?? false)),
    getCurrentCaption: vi.fn(() => null),
    onCaptionChange: vi.fn(),
  } as unknown as SpeechSystem
}

function assessment(
  overall: QualityRating = 'good',
  frameRateBelowMinimum = false,
  classification: PronatorDriftAssessment['overallClassification'] = 'no_significant_drift'
): PronatorDriftAssessment {
  const arm = {
    baselineWristHeight: 0.5,
    maximumDownwardDriftNormalised: 0.01,
    driftDurationMilliseconds: 0,
    driftOnsetSeconds: null,
    maximumElbowFlexionChangeDegrees: 2,
    estimatedPalmRotationChangeDegrees: 5,
    possiblePronation: false,
    sustainedDownwardDrift: false,
    confidence: 0.9,
  }
  return {
    assessmentId: 'a1',
    startedAt: '2024-01-01T00:00:00.000Z',
    completedAt: '2024-01-01T00:00:30.000Z',
    durationSeconds: 30,
    deviceType: 'desktop',
    orientation: 'landscape',
    modelVersions: { poseModel: 'pose_landmarker_full', handModel: 'hand_landmarker' },
    quality: {
      overall,
      metrics: {
        validFramePercentage: 95,
        avgPoseConfidence: 0.85,
        avgLeftHandConfidence: 0.8,
        avgRightHandConfidence: 0.8,
        cameraStability: 0.95,
        subjectVisibilityRate: 0.98,
        lightingAdequacyRate: 0.99,
        excessiveTorsoMovement: false,
        handsRemainedVisible: true,
        startingPoseValid: true,
        fullDurationCompleted: true,
      },
      primaryFailureReason: overall === 'unable_to_assess' ? 'Too few valid frames' : null,
      reasons: [],
    },
    leftArm: arm,
    rightArm: arm,
    overallClassification: classification,
    analysisMeta: { effectiveFrameRate: frameRateBelowMinimum ? 6 : 24, frameRateBelowMinimum },
  } as unknown as PronatorDriftAssessment
}

const finding = () => screen.getByTestId('classification-announcement')

describe('ResultsScreen: finding confidence (08)', () => {
  it('a normal run has no confidence note', () => {
    render(<ResultsScreen dispatch={vi.fn()} assessment={assessment()} />)
    expect(finding().textContent).toBe('No significant arm drift was observed')
    expect(screen.queryByTestId('low-confidence-note')).toBeNull()
  })

  it('a low-frame-rate run adds the note to the finding, with the warning under it', () => {
    render(<ResultsScreen dispatch={vi.fn()} assessment={assessment('good', true)} />)
    expect(finding().textContent).toBe('No significant arm drift was observed' + LOW_CONFIDENCE_SUFFIX)
    // The warning sits in the quality section, right after the finding.
    const quality = screen.getByLabelText('Assessment quality')
    expect(quality.contains(screen.getByTestId('reduced-reliability-note'))).toBe(true)
    expect(finding().nextElementSibling).toBe(quality)
  })

  it('a low-quality run adds the note too', () => {
    render(<ResultsScreen dispatch={vi.fn()} assessment={assessment('low')} />)
    expect(screen.getByTestId('low-confidence-note').textContent).toBe(LOW_CONFIDENCE_SUFFIX)
  })

  it('"unable to assess" does not get the note', () => {
    render(
      <ResultsScreen
        dispatch={vi.fn()}
        assessment={assessment('unable_to_assess', true, 'unable_to_assess')}
      />
    )
    expect(screen.queryByTestId('low-confidence-note')).toBeNull()
  })
})

describe('ResultsScreen: recorded video section (08)', () => {
  it('is hidden when recording was not chosen', () => {
    render(<ResultsScreen dispatch={vi.fn()} assessment={assessment()} recordingRequested={false} />)
    expect(screen.queryByTestId('recording-section')).toBeNull()
  })

  it('still says "No recording available" when recording was chosen but none exists', () => {
    render(<ResultsScreen dispatch={vi.fn()} assessment={assessment()} recordingRequested recording={null} />)
    expect(screen.getByTestId('no-recording')).toBeTruthy()
  })
})

describe('ResultsScreen: completion message (08)', () => {
  it('is spoken once when the result appears', async () => {
    const s = speech()
    await act(async () => {
      render(<ResultsScreen dispatch={vi.fn()} assessment={assessment()} speechSystem={s} announceCompletion />)
    })
    expect(s.speak).toHaveBeenCalledTimes(1)
    expect(s.speak).toHaveBeenCalledWith(COMPLETION_MESSAGE, { rate: 145 })
    expect(screen.queryByTestId('completion-caption')).toBeNull()
  })

  it('is shown as text when speech is muted', async () => {
    const s = speech({ muted: true })
    await act(async () => {
      render(<ResultsScreen dispatch={vi.fn()} assessment={assessment()} speechSystem={s} announceCompletion />)
    })
    expect(s.speak).not.toHaveBeenCalled()
    expect(screen.getByTestId('completion-caption').textContent).toBe(COMPLETION_MESSAGE)
  })

  it('is not played unless asked (standalone use)', async () => {
    const s = speech()
    await act(async () => {
      render(<ResultsScreen dispatch={vi.fn()} assessment={assessment()} speechSystem={s} />)
    })
    expect(s.speak).not.toHaveBeenCalled()
  })
})
