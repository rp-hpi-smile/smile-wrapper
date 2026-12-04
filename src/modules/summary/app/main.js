/** Summary module entry: init(mountEl, { participantId }) renders one case; destroy() tears it down. */
import { h, replace } from '../util/dom.js'
import { setTimeZone } from '../util/time.js'
import { loadConfig } from '../config.js'
import { createSource } from '../data/sources/index.js'
import { buildDataset } from '../data/pipeline.js'
import { setState } from '../state.js'
import { renderIdentity } from '../ui/identity.js'
import { renderStrip } from '../ui/statusStrip.js'
import { renderFA } from '../ui/panelFA.js'
import { renderSP } from '../ui/panelSP.js'
import { renderPLR } from '../ui/panelPLR.js'
import { renderPD } from '../ui/panelPD.js'
import { destroyCharts } from '../ui/panelCommon.js'
import { toast, setToastMount, clearToastHost } from '../ui/toast.js'
import { ensureVendors, teardownVendors } from './vendorLoad.js'
import { normalizeCaseId } from './caseId.js'

let root = null // current mount element
let token = 0 // invalidates in-flight init calls after destroy()/re-init

function showError(el, msg) {
  replace(el, h('div', { class: 'card warnbar', role: 'alert' }, msg))
}

/**
 * Render the report for one participant into mountEl.
 * @param {HTMLElement} mountEl @param {{participantId:string}} opts
 */
export async function init(mountEl, { participantId } = {}) {
  const my = ++token
  root = mountEl
  setToastMount(mountEl)
  const stale = () => my !== token || root !== mountEl
  try {
    const C = await loadConfig()
    if (stale()) return
    setTimeZone(C.app.timezone, C.app.assumedOffsetMinutes)
    setState({ config: C, loading: true })
    await ensureVendors(mountEl)
    if (stale()) return
    const src = createSource(C.app.dataSource.mode, C.app, C.sources, [])
    const raw = await src.fetchAll(() => {})
    if (stale()) return
    const ds = buildDataset(raw, { cfg: C.app, rules: C.rules, aliases: C.aliases, faRef: C.faRef })
    const id = normalizeCaseId(participantId)
    const c = ds.cases.find((x) => x.combinedId === id)
    setState({
      dataset: ds,
      loading: false,
      caseId: c ? c.combinedId : null,
      view: 'dashboard',
      expanded: null,
    })
    if (!c) {
      replace(
        mountEl,
        h('div', { class: 'card warnbar', role: 'alert' }, `No report found for ${participantId}`),
      )
      return
    }
    destroyCharts()
    const pdfBtn = h('button', { class: 'btn primary', id: 'pdfBtn', type: 'button' }, 'PDF')
    pdfBtn.addEventListener('click', async () => {
      if (pdfBtn.disabled) return
      pdfBtn.disabled = true
      const label = 'PDF'
      try {
        const { generateReport } = await import('../export/pdf/report.js')
        await generateReport(c, ds, C, (p) => {
          pdfBtn.textContent = `PDF ${Math.round(p * 100)}%`
        })
        toast('PDF report generated.')
      } catch (e) {
        console.error(e)
        toast(`PDF generation failed (${e && e.message ? e.message : String(e)}).`, 'err', 8000)
      } finally {
        pdfBtn.disabled = false
        pdfBtn.textContent = label
      }
    })
    const toolbar = h(
      'div',
      {
        class: 'pdf-toolbar',
        style: { display: 'flex', justifyContent: 'flex-end', marginBottom: '12px' },
      },
      pdfBtn,
    )
    const render = () => {
      destroyCharts()
      const exp = (t) => ({
        expanded: expanded === t,
        onExpand: (tt) => {
          expanded = expanded === tt ? null : tt
          setState({ expanded })
          render()
        },
      })
      const panels = [
        renderFA(c, C, exp('FA')),
        renderSP(c, C, exp('SP')),
        renderPLR(c, C, exp('PLR')),
        renderPD(c, C, exp('PD')),
      ]
      replace(
        mountEl,
        toolbar,
        renderIdentity(c, C),
        renderStrip(c, C, (t) => {
          const el = mountEl.querySelector(`#panel-${t}`)
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }),
        h('div', { class: 'grid2' }, panels),
      )
    }
    let expanded = null
    render()
  } catch (e) {
    if (stale()) return
    setState({ loading: false })
    showError(mountEl, 'Data load failed: ' + (e && e.message ? e.message : String(e)))
  }
}

/** Dispose charts, injected scripts, toast host and all rendered DOM; reset module refs. */
export function destroy() {
  token++
  destroyCharts()
  teardownVendors()
  clearToastHost()
  if (root) root.replaceChildren()
  root = null
  setState({ config: null, dataset: null, caseId: null, loading: false, expanded: null })
}
