// Temporary harness: mounts the Summary module with fixture CSVs served in place of Google Sheets.
import appCss from '../src/modules/summary/css/app.css?inline'
import { fontFacesCss } from '../src/modules/summary/app/fontFaces.js'
import sources from '../src/modules/summary/config/sources.json'
import { gvizUrl } from '../src/modules/summary/data/sources/gvizSource.js'
import fa from './fixtures/fa.csv?raw'
import sessions from './fixtures/sessions.csv?raw'
import parameters from './fixtures/parameters.csv?raw'
import plr from './fixtures/plr.csv?raw'
import pd from './fixtures/pd.csv?raw'
import faEmotions from './fixtures/fa_emotions.csv?raw'
import plrTraces from './fixtures/plr_traces.csv?raw'
import pdSeries from './fixtures/pd_timeseries.csv?raw'

const byKey = {
  FA: fa,
  SPS: sessions,
  SPP: parameters,
  PLR: plr,
  PD: pd,
  FAE: faEmotions,
  PLRT: plrTraces,
  PDT: pdSeries,
}
const byUrl = new Map(sources.tableKeys.map((k) => [gvizUrl(sources[k]), byKey[k]]))

const realFetch = window.fetch.bind(window)
window.fetch = async (url, opts) => {
  const u = String(url)
  if (byUrl.has(u)) return new Response(byUrl.get(u), { status: 200 })
  if (u.includes('docs.google.com')) return new Response('not found', { status: 404 })
  return realFetch(url, opts)
}

for (const css of [fontFacesCss, appCss]) {
  const s = document.createElement('style')
  s.textContent = css
  document.head.appendChild(s)
}

const id = new URLSearchParams(location.search).get('id') || 'Dev Kumar'
const { init } = await import('../src/modules/summary/app/main.js')
await init(document.getElementById('summary-app'), {
  participantId: id,
  onNewParticipant: () => console.log('new participant'),
})
// give chart animations time to settle, then flag completion
setTimeout(() => document.body.setAttribute('data-ready', '1'), 1500)
