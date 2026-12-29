import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

const { mountSpeech, destroySpeech, navigate } = vi.hoisted(() => ({
  mountSpeech: vi.fn(),
  destroySpeech: vi.fn(),
  navigate: vi.fn(),
}))

vi.mock('@/modules/speech/src/app/library.js', () => ({ mountSpeech, destroySpeech, navigate }))

import SpeechView from '../SpeechView.vue'
import { useSessionStore } from '@/stores/session.js'
import { state } from '@/modules/speech/src/app/state.js'

async function mountView(language) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().language = language
  const wrapper = mount(SpeechView, { global: { plugins: [pinia] }, attachTo: document.body })
  await flushPromises()
  return wrapper
}

describe('SpeechView language from Intake', () => {
  beforeEach(() => {
    state.lang = 'en'
    document.body.innerHTML = ''
  })

  it('pre-selects and locks the Intake language', async () => {
    const wrapper = await mountView('ta')
    expect(state.lang).toBe('ta')
    expect(state.hostLocks.lang).toBe(true)
    wrapper.unmount()
  })

  it('shows the participant ID but keeps exporting the full name', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const store = useSessionStore()
    store.full_name = 'Jane Doe'
    store.participant_id = 'Jane Doe - 05012026'
    const wrapper = mount(SpeechView, { global: { plugins: [pinia] }, attachTo: document.body })
    await flushPromises()
    expect(state.hostParticipantId).toBe('Jane Doe - 05012026')
    expect(state.meta.participant).toBe('Jane Doe')
    wrapper.unmount()
  })

  it('leaves the language editable when Intake set none or an unknown one', async () => {
    for (const language of ['', 'xx']) {
      const wrapper = await mountView(language)
      expect(state.lang).toBe('en')
      expect(state.hostLocks.lang).toBe(false)
      wrapper.unmount()
    }
  })
})
