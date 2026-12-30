import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import {
  CompletionScreen,
  SPINNER_DELAY_MS,
  RESULT_POLL_MS,
  RESULT_WAIT_MAX_MS,
} from './CompletionScreen'
import type { SpeechSystem } from '../audio/SpeechSystem'
import type { PronatorDriftAssessment } from '../types/index'

// ─── Test Helpers ────────────────────────────────────────────────────────────

function createMockSpeechSystem(): SpeechSystem {
  return {
    speak: vi.fn(async () => {}),
    cancel: vi.fn(),
    setVolume: vi.fn(),
    setMuted: vi.fn(),
    isMuted: vi.fn(() => false),
    isAvailable: vi.fn(() => true),
    getCurrentCaption: vi.fn(() => null),
    onCaptionChange: vi.fn(),
  } as unknown as SpeechSystem
}

/** Minimal mock PronatorDriftAssessment. */
function createMockAssessment(): PronatorDriftAssessment {
  return {
    assessmentId: 'test-uuid-1234',
    startedAt: '2024-01-01T00:00:00.000Z',
    completedAt: '2024-01-01T00:00:30.000Z',
    durationSeconds: 30,
    deviceType: 'desktop',
    orientation: 'portrait',
    modelVersions: {
      poseModel: 'pose_landmarker_full',
      handModel: 'hand_landmarker',
    },
    quality: {
      overall: 'good',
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
      primaryFailureReason: null,
      reasons: [],
    },
    leftArm: {
      baselineWristHeight: 0.5,
      maximumDownwardDriftNormalised: 0.01,
      driftDurationMilliseconds: 0,
      driftOnsetSeconds: null,
      maximumElbowFlexionChangeDegrees: 2,
      estimatedPalmRotationChangeDegrees: 5,
      possiblePronation: false,
      sustainedDownwardDrift: false,
      confidence: 0.9,
    },
    rightArm: {
      baselineWristHeight: 0.5,
      maximumDownwardDriftNormalised: 0.02,
      driftDurationMilliseconds: 0,
      driftOnsetSeconds: null,
      maximumElbowFlexionChangeDegrees: 3,
      estimatedPalmRotationChangeDegrees: 4,
      possiblePronation: false,
      sustainedDownwardDrift: false,
      confidence: 0.88,
    },
    overallClassification: 'no_significant_drift',
  }
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('CompletionScreen', () => {
  const mockDispatch = vi.fn()
  let mockAssessment: PronatorDriftAssessment

  beforeEach(() => {
    vi.useFakeTimers()
    mockDispatch.mockClear()
    mockAssessment = createMockAssessment()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows results straight away when the result is ready (no spinner)', async () => {
    await act(async () => {
      render(
        <CompletionScreen
          dispatch={mockDispatch}
          buildAssessment={() => mockAssessment}
          isResultReady={() => true}
        />,
      )
    })
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'SHOW_RESULTS', assessment: mockAssessment })
    expect(screen.queryByText('Preparing results…')).toBeNull()
  })

  it('treats the result as ready when no readiness check is given', async () => {
    await act(async () => {
      render(<CompletionScreen dispatch={mockDispatch} assessment={mockAssessment} />)
    })
    expect(mockDispatch).toHaveBeenCalledTimes(1)
  })

  it('does not speak the completion message (it plays on the Results screen)', async () => {
    const speech = createMockSpeechSystem()
    await act(async () => {
      render(
        <CompletionScreen
          dispatch={mockDispatch}
          speechSystem={speech}
          assessment={mockAssessment}
        />,
      )
    })
    expect(speech.speak).not.toHaveBeenCalled()
  })

  it('shows a spinner only once processing takes longer than 1 s', async () => {
    let ready = false
    await act(async () => {
      render(
        <CompletionScreen
          dispatch={mockDispatch}
          buildAssessment={() => mockAssessment}
          isResultReady={() => ready}
        />,
      )
    })
    await act(async () => {
      vi.advanceTimersByTime(SPINNER_DELAY_MS - 100)
    })
    expect(screen.queryByText('Preparing results…')).toBeNull()
    await act(async () => {
      vi.advanceTimersByTime(200)
    })
    expect(screen.getByText('Preparing results…')).toBeDefined()
    expect(mockDispatch).not.toHaveBeenCalled()

    ready = true
    await act(async () => {
      vi.advanceTimersByTime(RESULT_POLL_MS)
    })
    expect(mockDispatch).toHaveBeenCalledTimes(1)
  })

  it('builds the assessment at the moment results are shown', async () => {
    let ready = false
    const build = vi.fn(() => mockAssessment)
    await act(async () => {
      render(
        <CompletionScreen
          dispatch={mockDispatch}
          buildAssessment={build}
          isResultReady={() => ready}
        />,
      )
    })
    expect(build).not.toHaveBeenCalled()
    ready = true
    await act(async () => {
      vi.advanceTimersByTime(RESULT_POLL_MS)
    })
    expect(build).toHaveBeenCalledTimes(1)
  })

  it('shows results anyway after the longest wait when no result is stored', async () => {
    await act(async () => {
      render(
        <CompletionScreen
          dispatch={mockDispatch}
          buildAssessment={() => mockAssessment}
          isResultReady={() => false}
        />,
      )
    })
    await act(async () => {
      vi.advanceTimersByTime(RESULT_WAIT_MAX_MS - RESULT_POLL_MS * 2)
    })
    expect(mockDispatch).not.toHaveBeenCalled()
    await act(async () => {
      vi.advanceTimersByTime(RESULT_POLL_MS * 3)
    })
    expect(mockDispatch).toHaveBeenCalledTimes(1)
  })

  it('dispatches SHOW_RESULTS only once', async () => {
    await act(async () => {
      render(
        <CompletionScreen
          dispatch={mockDispatch}
          buildAssessment={() => mockAssessment}
          isResultReady={() => true}
        />,
      )
    })
    await act(async () => {
      vi.advanceTimersByTime(RESULT_WAIT_MAX_MS * 2)
    })
    expect(mockDispatch).toHaveBeenCalledTimes(1)
  })

  it('has an accessible region label', async () => {
    await act(async () => {
      render(<CompletionScreen dispatch={mockDispatch} isResultReady={() => false} />)
    })
    expect(screen.getByRole('region', { name: 'Assessment Complete' })).toBeDefined()
  })
})
