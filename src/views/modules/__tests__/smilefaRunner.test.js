import { describe, it, expect, beforeEach, vi } from 'vitest'
import { ProtocolRunner } from '@/modules/smilefa/js/protocol/runner.js'

// One 5 s rest phase with no compliance rule, so only the pause logic matters.
const protocol = {
  phases: [{ id: 'P1', i18n: 'phase.rest', hold_ms: 5000, repetitions: 1, compliance: null }],
}
const landmarksCfg = { blendshapes: { side_map: {} } }

function makeRunner(extra = {}) {
  const calls = { pause: [], countdown: [], complete: null }
  const r = new ProtocolRunner({
    protocol,
    thresholds: {},
    landmarksCfg,
    speak: () => {},
    t: (k) => k,
    onPhase: () => {},
    onTick: () => {},
    onInstruction: () => {},
    onPauseState: (p, reason) => calls.pause.push([p, reason]),
    onResumeCountdown: (n) => calls.countdown.push(n),
    onComplete: (b) => (calls.complete = b),
    ...extra,
  })
  return { r, calls }
}

const ok = { valid: true, prim: null, blendshapes: [], bsIndex: {} }
const bad = (reason) => ({ ...ok, valid: false, pauseReason: reason })

// Feed frames every 100 ms from t0 until t1 (exclusive).
function feed(r, t0, t1, sample) {
  for (let t = t0; t < t1; t += 100) r.onFrame(t, sample)
}

describe('smilefa ProtocolRunner pause and 3-2-1', () => {
  let now
  beforeEach(() => {
    now = 0
    vi.spyOn(performance, 'now').mockImplementation(() => now)
  })

  it('without the countdown option it resumes on the first valid frame (as before)', () => {
    const { r, calls } = makeRunner()
    r.start()
    feed(r, 0, 1000, ok)
    feed(r, 1000, 3000, bad('pose'))
    feed(r, 3000, 7100, ok)
    expect(calls.pause).toEqual([
      [true, 'pose'],
      [false, undefined],
    ])
    expect(calls.countdown).toEqual([])
    // 5 s of valid time: 1 s before + 4 s after the 2 s pause.
    expect(calls.complete).not.toBe(null)
    expect(calls.complete.P1.length).toBe(1000 / 100 + 4000 / 100 + 1)
  })

  it('reports the check that caused the pause and updates it when it changes', () => {
    const { r, calls } = makeRunner()
    r.start()
    feed(r, 0, 500, ok)
    feed(r, 500, 800, bad('face'))
    feed(r, 800, 1100, bad('pose'))
    expect(calls.pause).toEqual([
      [true, 'face'],
      [true, 'pose'],
    ])
  })

  it('holds for 3-2-1 after a long pause and keeps no frames during it', () => {
    const { r, calls } = makeRunner({ resumeCountdownMs: 3000, resumeCountdownAfterMs: 600 })
    r.start()
    feed(r, 0, 1000, ok) // 10 frames
    feed(r, 1000, 3000, bad('pose'))
    feed(r, 3000, 6000, ok) // countdown: not recorded
    expect(calls.countdown[0]).toBe(3)
    expect(calls.countdown).toContain(2)
    expect(calls.countdown).toContain(1)
    expect(r.paused).toBe(true)
    const before = r.buffers.P1.length
    expect(before).toBe(10)
    feed(r, 6000, 10100, ok)
    expect(calls.pause.at(-1)).toEqual([false, undefined])
    expect(calls.complete).not.toBe(null)
  })

  it('a check failing during the 3-2-1 brings the overlay back and restarts the count', () => {
    const { r, calls } = makeRunner({ resumeCountdownMs: 3000, resumeCountdownAfterMs: 600 })
    r.start()
    feed(r, 0, 500, ok)
    feed(r, 500, 1500, bad('lighting'))
    feed(r, 1500, 2500, ok) // counting down
    feed(r, 2500, 2700, bad('lighting')) // fails again
    expect(calls.pause.at(-1)).toEqual([true, 'lighting'])
    calls.countdown.length = 0
    feed(r, 2700, 3000, ok)
    expect(calls.countdown[0]).toBe(3) // full 3-2-1 again
  })

  it('a short blip resumes at once without a countdown', () => {
    const { r, calls } = makeRunner({ resumeCountdownMs: 3000, resumeCountdownAfterMs: 600 })
    r.start()
    feed(r, 0, 500, ok)
    feed(r, 500, 700, bad('fps')) // 200 ms
    feed(r, 700, 800, ok)
    expect(calls.countdown).toEqual([])
    expect(r.paused).toBe(false)
  })
})
