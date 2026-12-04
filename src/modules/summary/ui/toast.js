/** Toast notifications. The host lives inside the module's mount element, never document.body. */
import { h } from '../util/dom.js'

let mountEl = null
let toastHost = null

/** Set the mount element under which the toast host is created. Called by init. */
export function setToastMount(el) {
  mountEl = el || null
  toastHost = null
}

/** Remove the toast host and reset module state. Called by destroy. */
export function clearToastHost() {
  if (toastHost) toastHost.remove()
  toastHost = null
  mountEl = null
}

/**
 * Show a toast. No-op if no mount element has been set.
 * @param {string} msg @param {'info'|'warn'|'err'} [kind] @param {number} [ms]
 */
export function toast(msg, kind = 'info', ms = 4500) {
  if (!mountEl) return
  if (!toastHost || !mountEl.contains(toastHost)) {
    // Sit above the fixed action bar (64px) that app/main.js renders at the bottom of the screen.
    toastHost = h('div', { id: 'toasts', 'aria-live': 'polite', style: { bottom: '80px' } })
    mountEl.appendChild(toastHost)
  }
  const host = toastHost
  const t = h('div', { class: `toast ${kind}`, role: kind === 'err' ? 'alert' : 'status' }, msg)
  host.appendChild(t)
  setTimeout(() => t.remove(), ms)
}
