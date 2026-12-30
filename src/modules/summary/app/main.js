/** Summary module entry: init(mountEl, { participantId, onNewParticipant }) renders one case; destroy() tears it down. */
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
import { smileConfirm, NEW_PARTICIPANT_CONFIRM } from '../../../styles/smileComponents.js'

let root = null // current mount element
let token = 0 // invalidates in-flight init calls after destroy()/re-init

const BAR_HEIGHT = 64 // px; the spacer below the report keeps the last panel clear of the fixed bar

let onNewParticipant = null // host callback (SummaryView resets the session and routes to intake)

/**
 * Fixed overlay bar at the bottom of the screen holding the report actions.
 * @param {HTMLElement|null} pdfBtn omitted when there is no report to export
 * @returns {HTMLElement[]} the bar plus a spacer that reserves its height in the page flow
 */
function actionBar(pdfBtn) {
  let newBtn = null
  if (onNewParticipant) {
    const cb = onNewParticipant
    newBtn = h(
      'button',
      { class: 'btn smile-btn smile-btn--secondary', id: 'newParticipantBtn', type: 'button' },
      'New Participant',
    )
    // Confirm first; Cancel keeps the session.
    newBtn.addEventListener('click', async () => {
      const ok = await smileConfirm({ message: NEW_PARTICIPANT_CONFIRM, confirmLabel: 'Start new', cancelLabel: 'Cancel' })
      if (ok) cb()
    })
  }
  const bar = h(
    'div',
    {
      class: 'summary-action-bar',
      role: 'toolbar',
      'aria-label': 'Report actions',
      style: {
        position: 'fixed',
        left: '0',
        right: '0',
        bottom: '0',
        zIndex: '50',
        display: 'flex',
        justifyContent: 'flex-end',
        alignItems: 'center',
        gap: '12px',
        height: `${BAR_HEIGHT}px`,
        padding: '0 16px',
        background: 'rgba(5, 8, 16, 0.92)',
        borderTop: '1px solid var(--hairline)',
        backdropFilter: 'blur(6px)',
      },
    },
    pdfBtn,
    newBtn,
  )
  const spacer = h('div', { 'aria-hidden': 'true', style: { height: `${BAR_HEIGHT + 12}px` } })
  return [spacer, bar]
}

function showError(el, msg) {
  replace(el, h('div', { class: 'card smile-card warnbar', role: 'alert' }, msg), ...actionBar(null))
}

/**
 * Render the report for one participant into mountEl.
 * @param {HTMLElement} mountEl
 * @param {{participantId:string, onNewParticipant?:() => void}} opts
 *   onNewParticipant: when given, a "New Participant" button in the action bar calls it
 */
export async function init(mountEl, { participantId, onNewParticipant: onNew } = {}) {
  const my = ++token
  root = mountEl
  onNewParticipant = typeof onNew === 'function' ? onNew : null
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
        h('div', { class: 'card smile-card warnbar', role: 'alert' }, `No report found for ${participantId}`),
        ...actionBar(null),
      )
      return
    }
    destroyCharts()
    const pdfBtn = h('button', { class: 'btn primary smile-btn smile-btn--primary', id: 'pdfBtn', type: 'button' }, 'PDF')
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
    const bar = actionBar(pdfBtn)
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
        renderIdentity(c, C),
        renderStrip(c, C, (t) => {
          const el = mountEl.querySelector(`#panel-${t}`)
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }),
        h('div', { class: 'grid2' }, panels),
        ...bar,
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
  onNewParticipant = null
  setState({ config: null, dataset: null, caseId: null, loading: false, expanded: null })
}
