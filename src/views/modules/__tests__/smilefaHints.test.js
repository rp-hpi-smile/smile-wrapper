import { describe, it, expect } from 'vitest'
import { frameQuality } from '@/modules/smilefa/js/engine/quality.js'
import thresholds from '@/modules/smilefa/config/thresholds.json'
import {
  firstFailingCheck,
  SETUP_ACTIONS,
  PAUSE_REASONS,
} from '@/modules/smilefa/js/ui/hints.js'

// A frame that passes every hard check with the real thresholds.json.
const good = {
  faceDetected: true,
  faceCount: 1,
  yawDeg: 2,
  pitchDeg: 1,
  rollDeg: 1,
  faceWidthPx: 300,
  iodPx: 120,
  luminanceMean: 140,
  lightingSideRatio: 0.95,
  fps: 30,
  occlusion: false,
}
const check = (over) => firstFailingCheck(frameQuality({ ...good, ...over }, thresholds).hardFails)

describe('smilefa hints (first failing check -> plain-language action)', () => {
  it('no failing check -> no action', () => {
    expect(check({})).toBe(null)
  })

  it('maps each check to its action', () => {
    expect(check({ faceWidthPx: 100 })).toBe('distance')
    expect(check({ yawDeg: 30 })).toBe('pose')
    expect(check({ luminanceMean: 20 })).toBe('lighting')
    expect(check({ lightingSideRatio: 0.5 })).toBe('lighting_balance')
    expect(check({ fps: 5 })).toBe('fps')
    expect(SETUP_ACTIONS.lighting_balance).toBe(
      'Light is stronger on one side - turn to face the light',
    )
    expect(SETUP_ACTIONS.distance).toBe('Move closer')
  })

  it('no face wins over everything that follows from it', () => {
    expect(
      check({ faceDetected: false, faceCount: 0, yawDeg: 90, faceWidthPx: 0 }),
    ).toBe('face')
  })

  it('two faces is reported separately from no face', () => {
    expect(check({ faceCount: 2 })).toBe('faces')
  })

  it('uses checklist order when several checks fail', () => {
    expect(check({ yawDeg: 30, lightingSideRatio: 0.5 })).toBe('pose')
    expect(check({ faceWidthPx: 100, fps: 5 })).toBe('distance')
  })

  it('has a pause overlay entry for every check', () => {
    for (const k of Object.keys(SETUP_ACTIONS)) expect(PAUSE_REASONS[k]).toBeTruthy()
    expect(PAUSE_REASONS.pose.title).toBe('Face turned away')
  })
})
