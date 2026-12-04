import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import fc from 'fast-check'

const { mountSpeech, destroySpeech, navigate, setParticipantSpy } = vi.hoisted(() => ({
  mountSpeech: vi.fn(),
  destroySpeech: vi.fn(),
  navigate: vi.fn(),
  setParticipantSpy: vi.fn(),
}))

vi.mock('@/modules/speech/src/app/library.js', () => ({ mountSpeech, destroySpeech, navigate }))

// Wrap the real setParticipant so state.meta is populated and calls are observable.
vi.mock('@/modules/speech/src/app/state.js', async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    setParticipant: (arg) => {
      setParticipantSpy(arg)
      return actual.setParticipant(arg)
    },
  }
})

import SpeechView from '../SpeechView.vue'
import { useSessionStore } from '@/stores/session.js'
import { state } from '@/modules/speech/src/app/state.js'
import { buildPayload } from '@/modules/speech/src/app/export.js'
import { safeParticipantId } from '@/utils/participant.js'

async function mountView({ participant_id, full_name }) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useSessionStore()
  store.participant_id = participant_id
  store.full_name = full_name
  const wrapper = mount(SpeechView, { global: { plugins: [pinia] }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

const stemOf = (participant) => (participant || 'session').replace(/[^\w-]/g, '_')

describe('SpeechView participant code (bug condition: full_name non-empty)', () => {
  beforeEach(() => {
    setParticipantSpy.mockClear()
    mountSpeech.mockClear()
    state.meta.participant = ''
    document.body.innerHTML = ''
  })

  it('pre-fills from full_name, not participant_id (Req 2.1)', async () => {
    const wrapper = await mountView({
      participant_id: 'Jane Doe - 05012025',
      full_name: 'Jane Doe',
    })
    expect(setParticipantSpy.mock.calls[0][0].participant).toBe('Jane Doe')
    expect(state.meta.participant).toBe('Jane Doe')
    wrapper.unmount()
  })

  it('strips filename-unsafe characters from full_name (Req 2.1)', async () => {
    const wrapper = await mountView({ participant_id: 'P-001', full_name: 'A/B: C' })
    expect(setParticipantSpy.mock.calls[0][0].participant).toBe('AB C')
    expect(state.meta.participant).toBe('AB C')
    wrapper.unmount()
  })

  it('treats whitespace-only full_name as empty (Req 3.1)', async () => {
    for (const full_name of ['   ', '\t\n ']) {
      setParticipantSpy.mockClear()
      const wrapper = await mountView({ participant_id: 'P-001', full_name })
      expect(setParticipantSpy.mock.calls[0][0].participant).toBeUndefined()
      wrapper.unmount()
    }
  })

  it('export meta.participant and filename stem use the full name (Req 2.2)', async () => {
    const wrapper = await mountView({
      participant_id: 'Jane Doe - 05012025',
      full_name: 'Jane Doe',
    })
    const { meta } = buildPayload()
    expect(meta.participant).toBe('Jane Doe')
    expect(stemOf(meta.participant)).toBe('Jane_Doe')
    wrapper.unmount()
  })

  it('property: participant equals safeParticipantId(full_name) for any non-empty name', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc
          .string({ minLength: 1, maxLength: 20 })
          .filter((s) => s === s.trim() && safeParticipantId(s).length > 0),
        fc.string({ minLength: 1, maxLength: 20 }),
        async (full_name, participant_id) => {
          fc.pre(safeParticipantId(participant_id) !== safeParticipantId(full_name))
          setParticipantSpy.mockClear()
          const wrapper = await mountView({ participant_id, full_name })
          const got = setParticipantSpy.mock.calls[0][0].participant
          wrapper.unmount()
          return got === safeParticipantId(full_name)
        },
      ),
      { numRuns: 25 },
    )
  })
})
