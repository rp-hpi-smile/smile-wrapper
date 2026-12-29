import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { useKeepFocusedVisible } from '../useKeepFocusedVisible.js'

// A visualViewport stand-in: 820 px tall screen with a 380 px keyboard.
function fakeViewport({ height = 440, offsetTop = 0 } = {}) {
  const vv = new EventTarget()
  vv.height = height
  vv.offsetTop = offsetTop
  return vv
}

const Host = defineComponent({
  setup() {
    const scroller = ref(null)
    useKeepFocusedVisible(scroller, { margin: 20 })
    return () =>
      h('main', { ref: scroller, class: 'scroller' }, [
        h('input', { id: 'name', type: 'text' }),
        h('input', { id: 'tick', type: 'checkbox' }),
      ])
  },
})

const flushFrame = () => new Promise((r) => setTimeout(r, 30))

// jsdom does not lay out, so give the container a plain settable scrollTop.
function scrollable(el) {
  let top = 0
  Object.defineProperty(el, 'scrollTop', {
    configurable: true,
    get: () => top,
    set: (v) => {
      top = v
    },
  })
  return el
}

describe('useKeepFocusedVisible', () => {
  let original
  beforeEach(() => {
    original = window.visualViewport
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 820 })
    vi.stubGlobal('requestAnimationFrame', (fn) => setTimeout(fn, 0))
    vi.stubGlobal('cancelAnimationFrame', (id) => clearTimeout(id))
  })
  afterEach(() => {
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: original })
    vi.unstubAllGlobals()
  })

  it('scrolls the container (not the page) so the field sits above the keyboard', async () => {
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: fakeViewport() })
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const w = mount(Host, { attachTo: document.body })
    scrollable(w.find('.scroller').element)
    const field = w.find('#name').element
    field.getBoundingClientRect = () => ({ top: 560, bottom: 610, left: 0, right: 0 })

    field.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    await flushFrame()

    const sc = w.find('.scroller').element
    // visible bottom = 440 - 20 margin = 420; field bottom 610 -> scroll by 190
    expect(sc.scrollTop).toBe(190)
    expect(sc.style.getPropertyValue('--kb-inset')).toBe('380px')
    expect(scrollTo).not.toHaveBeenCalled() // page was not scrolled (scrollY is 0)
    w.unmount()
  })

  it('ignores fields that do not open the keyboard', async () => {
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: fakeViewport() })
    const w = mount(Host, { attachTo: document.body })
    scrollable(w.find('.scroller').element)
    const tick = w.find('#tick').element
    tick.getBoundingClientRect = () => ({ top: 700, bottom: 740, left: 0, right: 0 })

    tick.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    await flushFrame()

    const sc = w.find('.scroller').element
    expect(sc.scrollTop).toBe(0)
    expect(sc.style.getPropertyValue('--kb-inset')).toBe('')
    w.unmount()
  })

  it('does nothing without visualViewport', async () => {
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: undefined })
    const w = mount(Host, { attachTo: document.body })
    scrollable(w.find('.scroller').element)
    const field = w.find('#name').element
    field.getBoundingClientRect = () => ({ top: 560, bottom: 610, left: 0, right: 0 })
    field.dispatchEvent(new FocusEvent('focusin', { bubbles: true }))
    await flushFrame()
    expect(w.find('.scroller').element.scrollTop).toBe(0)
    w.unmount()
  })
})
