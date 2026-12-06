import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'

// Stand-in for the transcriber worker: records what the page posts and lets
// the test reply as the worker would.
class FakeWorker {
  static last = null
  constructor(url) {
    this.url = String(url)
    this.sent = []
    this.terminated = false
    FakeWorker.last = this
  }
  postMessage(m) {
    this.sent.push(m)
  }
  terminate() {
    this.terminated = true
  }
  reply(data) {
    this.onmessage({ data })
  }
}

async function freshLocal() {
  vi.resetModules()
  return import('../src/app/local-asr.js')
}

beforeEach(() => {
  FakeWorker.last = null
  vi.stubGlobal('Worker', FakeWorker)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('local ASR assets', () => {
  it('uses the same version folder as scripts/speech-asr/fetch-assets.sh', async () => {
    const { ASSET_VERSION } = await freshLocal()
    // vitest runs from the repo root
    const script = readFileSync(
      resolve(process.cwd(), 'scripts/speech-asr/fetch-assets.sh'),
      'utf8',
    )
    expect(script).toContain(`ASR_VERSION=${ASSET_VERSION}\n`)
  })
})

describe('local-asr.js', () => {
  it('loads the worker with the versioned asset URL and reports status', async () => {
    const L = await freshLocal()
    const seen = []
    L.onLocalStatus((s) => seen.push(s))
    L.preloadLocal()
    L.preloadLocal() // second call is a no-op
    const w = FakeWorker.last
    expect(w.url).toMatch(/local-asr\.worker\.js/)
    expect(w.sent).toEqual([
      { type: 'init', base: new URL(`/speech-asr/${L.ASSET_VERSION}/`, location.href).href },
    ])
    expect(L.localStatus()).toBe('loading')
    w.reply({ type: 'ready' })
    expect(L.localStatus()).toBe('ready')
    expect(seen).toEqual(['loading', 'ready'])
  })

  it('streams a transcript and resolves the final text, ignoring other sessions', async () => {
    const L = await freshLocal()
    const texts = [],
      issues = []
    L.preloadLocal()
    const w = FakeWorker.last
    expect(
      L.startLocal(
        (t) => texts.push(t),
        (c) => issues.push(c),
      ),
    ).toBe(true)
    expect(issues).toEqual(['local-loading'])
    const sid = w.sent.at(-1).sid
    expect(w.sent.at(-1)).toEqual({ type: 'start', sid })
    w.reply({ type: 'ready' })
    expect(issues).toEqual(['local-loading', null])

    const chunk = new Float32Array(4800)
    L.pushLocal(chunk, 48000)
    expect(w.sent.at(-1)).toEqual({ type: 'audio', pcm: chunk, fs: 48000 })
    w.reply({ type: 'progress', sid, text: 'the park', audioSec: 0.1 })
    w.reply({ type: 'progress', sid, text: null, audioSec: 0.1 }) // unchanged text
    w.reply({ type: 'progress', sid: sid + 99, text: 'stale', audioSec: 0.1 })
    expect(texts).toEqual(['the park'])

    const done = L.finishLocal()
    expect(w.sent.at(-1)).toEqual({ type: 'finish' })
    L.pushLocal(chunk, 48000) // after finish: dropped
    expect(w.sent.at(-1)).toEqual({ type: 'finish' })
    w.reply({ type: 'final', sid, text: 'the park is far' })
    await expect(done).resolves.toBe('the park is far')
  })

  it('reports local-slow when decoding falls behind, and clears it', async () => {
    const L = await freshLocal()
    const issues = []
    L.preloadLocal()
    const w = FakeWorker.last
    w.reply({ type: 'ready' })
    L.startLocal(
      () => {},
      (c) => issues.push(c),
    )
    const sid = w.sent.at(-1).sid
    for (let i = 0; i < 60; i++) L.pushLocal(new Float32Array(4800), 48000) // 6 s pushed
    w.reply({ type: 'progress', sid, text: null, audioSec: 1 })
    expect(issues).toEqual(['local-slow'])
    w.reply({ type: 'progress', sid, text: null, audioSec: 5.5 })
    expect(issues).toEqual(['local-slow', null])
  })

  it('fails over cleanly when the model cannot load', async () => {
    const L = await freshLocal()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const issues = []
    L.preloadLocal()
    const w = FakeWorker.last
    L.startLocal(
      () => {},
      (c) => issues.push(c),
    )
    const done = L.finishLocal()
    w.reply({ type: 'error', msg: 'model file encoder.int8.onnx: HTTP 404' })
    expect(L.localStatus()).toBe('failed')
    await expect(done).resolves.toBeNull()
    expect(
      L.startLocal(
        () => {},
        () => {},
      ),
    ).toBe(false)
  })

  it('destroyLocal terminates the worker', async () => {
    const L = await freshLocal()
    L.preloadLocal()
    const w = FakeWorker.last
    L.destroyLocal()
    expect(w.terminated).toBe(true)
    expect(L.localStatus()).toBe('idle')
  })
})

describe('media.js routing', () => {
  async function freshMedia(ua) {
    vi.resetModules()
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua)
    const media = await import('../src/app/media.js')
    const capture = await import('../src/app/capture.js')
    const { state } = await import('../src/app/state.js')
    return { media, capture, state }
  }
  const ANDROID_UA =
    'Mozilla/5.0 (Linux; Android 12; SM-T505) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36'

  it('uses the on-device transcriber on Android for the four supported languages only', async () => {
    const { media } = await freshMedia(ANDROID_UA)
    expect(['en', 'zh', 'ms', 'ta'].map(media.useLocalASR)).toEqual([true, true, true, true])
    expect(['yue', 'ja', 'ko', 'th', 'my', 'nan'].some(media.useLocalASR)).toBe(false)
  })

  it('does not use it outside Android', async () => {
    const { media } = await freshMedia(
      'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/604.1',
    )
    expect(media.useLocalASR('en')).toBe(false)
  })

  it('on Android, transcribes from the capture chunks and stores the final text on stop', async () => {
    const { media, state } = await freshMedia(ANDROID_UA)
    const updates = []
    expect(
      media.startASR(
        'en',
        'read',
        (fin) => updates.push(fin),
        () => {},
      ),
    ).toBe(true)
    const w = FakeWorker.last
    expect(w.sent.map((m) => m.type)).toEqual(['init', 'start'])
    const sid = w.sent[1].sid
    w.reply({ type: 'ready' })
    w.reply({ type: 'progress', sid, text: 'the park', audioSec: 0.5 })
    expect(state.tx.read).toBe('the park')

    media.stopASR()
    expect(w.sent.at(-1)).toEqual({ type: 'finish' })
    w.reply({ type: 'final', sid, text: 'The park is far.' })
    await Promise.resolve()
    expect(state.tx.read).toBe('The park is far.')
    expect(updates).toEqual(['the park', 'The park is far.'])
  })

  it('does not start a transcriber for the sustained vowel', async () => {
    const { media } = await freshMedia(ANDROID_UA)
    expect(
      media.startASR(
        'en',
        'vowel',
        () => {},
        () => {},
      ),
    ).toBe(false)
    expect(FakeWorker.last).toBeNull()
  })
})
