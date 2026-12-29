import { onMounted, onBeforeUnmount } from 'vue'

/**
 * Keep the focused text field visible above the on-screen keyboard.
 *
 * Uses window.visualViewport to find the part of the screen the keyboard does
 * not cover, then scrolls the given container (not the page) so the field sits
 * inside it. While the keyboard is open the container gets a `--kb-inset`
 * custom property (keyboard height in px) so it can add matching bottom
 * padding and always has room to scroll the field up.
 *
 * @param {import('vue').Ref<HTMLElement|null>} scrollerRef scroll container
 * @param {{ margin?: number }} [opts] gap kept between field and keyboard/top
 */
export function useKeepFocusedVisible(scrollerRef, { margin = 24 } = {}) {
  const vv = typeof window !== 'undefined' ? window.visualViewport : null
  let active = null
  let frame = 0

  const opensKeyboard = (el) =>
    el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLInputElement &&
      !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file'].includes(
        el.type,
      ))

  /** Height of the area at the bottom that the keyboard covers. */
  function keyboardInset() {
    if (!vv) return 0
    return Math.max(0, Math.round(window.innerHeight - (vv.height + vv.offsetTop)))
  }

  function reveal() {
    frame = 0
    const el = active
    const sc = scrollerRef.value
    if (!el || !sc || !vv) return
    // The page itself stays put; only the form container scrolls.
    if (window.scrollY !== 0) window.scrollTo(0, 0)
    sc.style.setProperty('--kb-inset', keyboardInset() + 'px')
    const r = el.getBoundingClientRect()
    const top = vv.offsetTop + margin
    const bottom = vv.offsetTop + vv.height - margin
    if (r.bottom > bottom) sc.scrollTop += r.bottom - bottom
    else if (r.top < top) sc.scrollTop -= top - r.top
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(reveal)
  }

  function onFocusIn(e) {
    if (!opensKeyboard(e.target)) return
    active = e.target
    schedule()
  }

  function onFocusOut() {
    active = null
    // Drop the keyboard padding once no field is focused (keyboard closed).
    setTimeout(() => {
      if (!active && scrollerRef.value) scrollerRef.value.style.removeProperty('--kb-inset')
    }, 300)
  }

  onMounted(() => {
    const sc = scrollerRef.value
    if (!sc) return
    sc.addEventListener('focusin', onFocusIn)
    sc.addEventListener('focusout', onFocusOut)
    vv?.addEventListener('resize', schedule)
    vv?.addEventListener('scroll', schedule)
  })

  onBeforeUnmount(() => {
    const sc = scrollerRef.value
    sc?.removeEventListener('focusin', onFocusIn)
    sc?.removeEventListener('focusout', onFocusOut)
    vv?.removeEventListener('resize', schedule)
    vv?.removeEventListener('scroll', schedule)
    if (frame) cancelAnimationFrame(frame)
  })
}
