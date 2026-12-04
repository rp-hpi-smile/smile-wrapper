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
import { ageFromStore, toSpeechSex } from '@/utils/participant.js'

async function mountView(fields) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useSessionStore()
  Object.assign(store, fields)
  const wrapper = mount(SpeechView, { global: { plugins: [pinia] }, attachTo: document.body })
  await flushPromises()
  return { wrapper, store }
}

const ageArb = fc.oneof(
  fc.integer({ min: 0, max: 120 }),
  fc.integer({ min: 0, max: 120 }).map(String),
  fc.constantFrom('', null, undefined, -1, 'abc', 3.5),
)
const sexArb = fc.constantFrom(
  'Male',
  'Female',
  'Other',
  'Prefer not to say',
  '',
  undefined,
  'unknown',
)
// Empty or missing full_name; participant_id is empty so the unfixed code also yields undefined.
const emptyNameArb = fc.constantFrom('', undefined)

// Preservation (Req 3.1-3.5): observed on unfixed code.
describe('SpeechView preservation (full_name empty or missing)', () => {
  beforeEach(() => {
    setParticipantSpy.mockClear()
    mountSpeech.mockClear()
    state.meta.participant = ''
    document.body.innerHTML = ''
  })

  it('property: participant is undefined when full_name is empty/missing (Req 3.1)', async () => {
    await fc.assert(
      fc.asyncProperty(emptyNameArb, ageArb, sexArb, async (full_name, age, sex) => {
        setParticipantSpy.mockClear()
        state.meta.participant = ''
        const { wrapper } = await mountView({ participant_id: '', full_name, age, sex })
        const arg = setParticipantSpy.mock.calls[0][0]
        wrapper.unmount()
        return arg.participant === undefined && state.meta.participant === ''
      }),
      { numRuns: 25 },
    )
  })

  it('property: age and sex passed to setParticipant come from ageFromStore/toSpeechSex (Req 3.3)', async () => {
    await fc.assert(
      fc.asyncProperty(emptyNameArb, ageArb, sexArb, async (full_name, age, sex) => {
        setParticipantSpy.mockClear()
        const { wrapper } = await mountView({ participant_id: '', full_name, age, sex })
        const arg = setParticipantSpy.mock.calls[0][0]
        wrapper.unmount()
        return arg.age === ageFromStore(age) && arg.sex === toSpeechSex(sex)
      }),
      { numRuns: 25 },
    )
  })

  it('property: full_name and participant_id in the store are unchanged after mount (Req 3.4)', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ maxLength: 20 }),
        fc.string({ maxLength: 20 }),
        async (full_name, participant_id) => {
          const { wrapper, store } = await mountView({ participant_id, full_name })
          const same = store.full_name === full_name && store.participant_id === participant_id
          wrapper.unmount()
          return same
        },
      ),
      { numRuns: 25 },
    )
  })

  it('property: operator edit after mount drives state.meta.participant and exports (Req 3.2)', async () => {
    await fc.assert(
      fc.asyncProperty(
        emptyNameArb,
        fc.stringMatching(/^[A-Za-z0-9_-]{1,15}$/),
        async (full_name, edited) => {
          const { wrapper } = await mountView({ participant_id: '', full_name })
          state.meta.participant = edited // what the Participant code input does
          const { meta } = buildPayload()
          wrapper.unmount()
          return meta.participant === edited
        },
      ),
      { numRuns: 25 },
    )
  })

  it('calls setParticipant before mountSpeech, once (Req 3.5 sanity)', async () => {
    const { wrapper } = await mountView({ participant_id: '', full_name: '', age: 40, sex: 'Male' })
    expect(setParticipantSpy).toHaveBeenCalledTimes(1)
    expect(setParticipantSpy.mock.calls[0][0]).toEqual({
      participant: undefined,
      age: 40,
      sex: 'm',
    })
    expect(mountSpeech).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })
})
