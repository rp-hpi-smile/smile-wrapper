import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'

const { init, destroy, loaded } = vi.hoisted(() => ({
  init: vi.fn(),
  destroy: vi.fn(),
  loaded: vi.fn(),
}))

vi.mock('@/modules/summary/app/main.js', () => {
  loaded()
  return { init, destroy }
})

import SummaryView from '../SummaryView.vue'
import { useSessionStore } from '@/stores/session.js'
import { registerModuleReset } from '@/utils/newParticipant.js'

const styleTags = () => document.head.querySelectorAll('style[data-view-style="summary"]')

function makeRouter() {
  const Blank = { template: '<div />' }
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'intake', component: Blank },
      { path: '/summary', name: 'summary', component: Blank },
    ],
  })
}

function mountView(participantId, router = makeRouter()) {
  const pinia = createPinia()
  setActivePinia(pinia)
  useSessionStore().participant_id = participantId
  return mount(SummaryView, { global: { plugins: [pinia, router] }, attachTo: document.body })
}

describe('SummaryView', () => {
  beforeEach(() => {
    init.mockClear()
    destroy.mockClear()
    loaded.mockClear()
    document.body.innerHTML = ''
  })

  it('shows the register message and does not import the module when participant_id is empty (Req 2.6)', async () => {
    const wrapper = mountView('')
    await flushPromises()
    expect(wrapper.text()).toContain('Register a participant')
    expect(wrapper.find('#summary-app').exists()).toBe(false)
    expect(loaded).not.toHaveBeenCalled()
    expect(init).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('attaches summary style tags while mounted and removes them on unmount (Req 4.2-4.4)', async () => {
    const wrapper = mountView('P001')
    await flushPromises()
    expect(styleTags().length).toBeGreaterThan(0)
    wrapper.unmount()
    expect(styleTags().length).toBe(0)
  })

  it('calls init with the mount element and participant id, and destroy on unmount (Req 3.4)', async () => {
    const wrapper = mountView('P001')
    await flushPromises()
    expect(init).toHaveBeenCalledTimes(1)
    expect(init).toHaveBeenCalledWith(
      wrapper.find('#summary-app').element,
      expect.objectContaining({ participantId: 'P001', onNewParticipant: expect.any(Function) }),
    )
    wrapper.unmount()
    expect(destroy).toHaveBeenCalledTimes(1)
  })

  it('New Participant routes to intake and resets the session store without reloading', async () => {
    const router = makeRouter()
    await router.push({ name: 'summary' })
    const wrapper = mountView('P001', router)
    await flushPromises()
    const store = useSessionStore()
    store.setIntake({
      participant_id: 'P001',
      session_id: 'S1',
      full_name: 'A',
      age: '70',
      sex: 'f',
    })
    store.setModuleStatus('plr', 'done')
    const resetModule = vi.fn()
    registerModuleReset('test-module', resetModule)

    const { onNewParticipant } = init.mock.calls[0][1]
    await onNewParticipant()

    expect(resetModule).toHaveBeenCalledTimes(1)
    expect(router.currentRoute.value.name).toBe('intake')
    expect(store.participant_id).toBe('')
    expect(store.session_id).toBe('')
    expect(store.full_name).toBe('')
    expect(store.moduleStatus.plr).toBe('idle')
    wrapper.unmount()
  })

  it('skips init when unmounted before the dynamic import resolves (Req 3.5)', async () => {
    const wrapper = mountView('P001')
    wrapper.unmount()
    await flushPromises()
    expect(init).not.toHaveBeenCalled()
    expect(destroy).not.toHaveBeenCalled()
  })
})
