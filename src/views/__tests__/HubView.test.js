import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import HubView from '../HubView.vue'
import { useSessionStore } from '@/stores/session.js'

const Stub = { template: '<div />' }

// Node's own (file-less) localStorage global shadows jsdom's here; use an in-memory one.
const memoryStorage = () => {
  const m = new Map()
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    clear: () => m.clear(),
  }
}
vi.stubGlobal('localStorage', memoryStorage())

async function mountHub({ placementAck = true } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const store = useSessionStore()
  store.placement_ack = placementAck
  store.participant_id = 'Jane Doe - 05012026'
  store.language = 'en'
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/hub',
        component: HubView,
        children: [
          { path: 'smilefa', name: 'smilefa', component: Stub },
          { path: 'speech', name: 'speech', component: Stub },
          { path: 'plr', name: 'plr', component: Stub },
          { path: 'pronator', name: 'pronator', component: Stub },
        ],
      },
      { path: '/summary', name: 'summary', component: Stub },
      { path: '/intake', name: 'intake', component: Stub },
    ],
  })
  router.push('/hub/smilefa')
  await router.isReady()
  const wrapper = mount({ template: '<router-view />' }, { global: { plugins: [pinia, router] } })
  await flushPromises()
  return { wrapper, store, router }
}

// postMessage events in jsdom have an empty origin, so dispatch a MessageEvent directly.
function postPhase(phase) {
  window.dispatchEvent(
    new MessageEvent('message', {
      data: { type: 'smile:phase', phase },
      origin: window.location.origin,
      source: window,
    }),
  )
}

const sidebarCollapsed = (wrapper) => wrapper.find('nav.sidebar').classes().includes('collapsed')

describe('HubView side menu phase', () => {
  beforeEach(() => localStorage.clear())

  it('folds on capture, stays on setup, opens on result', async () => {
    const { wrapper } = await mountHub()
    expect(sidebarCollapsed(wrapper)).toBe(false)
    postPhase('capture')
    await flushPromises()
    expect(sidebarCollapsed(wrapper)).toBe(true)
    postPhase('setup')
    await flushPromises()
    expect(sidebarCollapsed(wrapper)).toBe(true)
    postPhase('result')
    await flushPromises()
    expect(sidebarCollapsed(wrapper)).toBe(false)
    wrapper.unmount()
  })

  it('ignores phase messages from another origin', async () => {
    const { wrapper } = await mountHub()
    window.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'smile:phase', phase: 'capture' },
        origin: 'https://evil.example',
        source: window,
      }),
    )
    await flushPromises()
    expect(sidebarCollapsed(wrapper)).toBe(false)
    wrapper.unmount()
  })

  it('the operator can still open the menu by hand during capture', async () => {
    const { wrapper } = await mountHub()
    postPhase('capture')
    await flushPromises()
    await wrapper.find('.sidebar-header button:last-child').trigger('click')
    expect(sidebarCollapsed(wrapper)).toBe(false)
    wrapper.unmount()
  })

  it('shows the participant ID from Intake', async () => {
    const { wrapper } = await mountHub()
    expect(wrapper.find('.session-tag').text()).toContain('Jane Doe - 05012026')
    wrapper.unmount()
  })
})

describe('HubView skipped module', () => {
  beforeEach(() => localStorage.clear())

  it('shows a grey dash marker for a skipped module and counts it as finished', async () => {
    const { wrapper, store } = await mountHub()
    window.__smileWrapper.onModuleStatus('plr', 'skipped')
    await flushPromises()
    const node = wrapper.find('a[href="/hub/plr"] .node')
    expect(node.classes()).toContain('skipped')
    expect(node.find('.status').attributes('aria-label')).toBe('Pupil: skipped, not done')
    expect(wrapper.find('.summary-overlay').exists()).toBe(false)
    for (const k of ['smilefa', 'speech', 'pronator']) store.setModuleStatus(k, 'sent')
    await flushPromises()
    expect(wrapper.find('.summary-overlay').exists()).toBe(true)
    wrapper.unmount()
  })
})

describe('HubView new participant (SMILE title)', () => {
  beforeEach(() => localStorage.clear())

  it('asks first; Cancel keeps the session, Start new goes to intake', async () => {
    const { wrapper, store, router } = await mountHub()
    await wrapper.find('.sidebar-header .brand').trigger('click')
    const dlg = document.querySelector('.smile-dialog')
    expect(dlg.textContent).toContain('Start a new participant? This clears the current session.')
    dlg.querySelector('.smile-dialog__cancel').click()
    await flushPromises()
    expect(store.participant_id).toBe('Jane Doe - 05012026')
    expect(router.currentRoute.value.name).toBe('smilefa')

    await wrapper.find('.sidebar-header .brand').trigger('click')
    document.querySelector('.smile-dialog__confirm').click()
    await flushPromises()
    expect(router.currentRoute.value.name).toBe('intake')
    expect(store.participant_id).toBe('')
    wrapper.unmount()
  })
})

describe('HubView placement card', () => {
  beforeEach(() => localStorage.clear())

  it('shows once per participant; "Got it" dismisses it', async () => {
    const { wrapper, store } = await mountHub({ placementAck: false })
    expect(wrapper.find('.placement-card').exists()).toBe(true)
    await wrapper.find('.placement-actions .btn-primary').trigger('click')
    expect(wrapper.find('.placement-card').exists()).toBe(false)
    expect(store.placement_ack).toBe(true)
    expect(localStorage.getItem('smile.placementCard.hidden')).toBeNull()
    wrapper.unmount()
  })

  it('"Don\'t show again" is remembered in localStorage', async () => {
    const first = await mountHub({ placementAck: false })
    await first.wrapper.find('.placement-actions .btn-ghost').trigger('click')
    expect(localStorage.getItem('smile.placementCard.hidden')).toBe('1')
    first.wrapper.unmount()
    const second = await mountHub({ placementAck: false })
    expect(second.wrapper.find('.placement-card').exists()).toBe(false)
    second.wrapper.unmount()
  })
})
