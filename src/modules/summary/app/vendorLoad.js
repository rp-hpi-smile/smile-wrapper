/* Vendor loading under Vite. Classic UMD scripts are imported with ?url (fingerprinted, base-aware)
   and injected as <script> tags into a module-owned container inside mountEl, leaving
   document.head/body untouched. The upstream CDN+SRI fallback is intentionally dropped. */
import papaUrl from '../vendor/papaparse.min.js?url'
import chartUrl from '../vendor/chart.umd.js?url'
import annotationUrl from '../vendor/chartjs-plugin-annotation.min.js?url'
import jspdfUrl from '../vendor/jspdf.umd.min.js?url'
import autotableUrl from '../vendor/jspdf.plugin.autotable.min.js?url'

const LIBS = [
  { test: () => window.Papa, url: papaUrl },
  { test: () => window.Chart, url: chartUrl },
  {
    test: () => {
      const C = window.Chart
      if (!C) return false
      try {
        if (C.registry.plugins.get('annotation')) return true
      } catch {
        /* not registered yet */
      }
      const P = window['chartjs-plugin-annotation']
      if (P) {
        C.register(P.default || P)
        return true
      }
      return false
    },
    url: annotationUrl,
  },
  { test: () => window.jspdf, url: jspdfUrl },
  { test: () => window.jspdf?.jsPDF?.API?.autoTable, url: autotableUrl },
]

let container = null // module-owned, created inside mountEl by ensureVendors()
const scriptTags = []

function load(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = src
    s.onload = resolve
    s.onerror = () => reject(new Error(`failed ${src}`))
    container.appendChild(s)
    scriptTags.push(s)
  })
}

/** Load Chart.js, annotation plugin, jsPDF and autoTable (skipping any already on window). */
export async function ensureVendors(mountEl) {
  if (!container) {
    container = document.createElement('div')
    container.hidden = true
    mountEl.appendChild(container)
  }
  for (const lib of LIBS) {
    if (lib.test()) continue
    await load(lib.url)
    if (!lib.test()) throw new Error(`Library did not initialise: ${lib.url}`)
  }
}

/** Remove injected tags and the container. Loaded globals stay on window. */
export function teardownVendors() {
  scriptTags.splice(0).forEach((s) => s.remove())
  container?.remove()
  container = null
}
