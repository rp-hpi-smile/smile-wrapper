/** Loads every /config JSON into one reference bundle. Fetch-only (no DOM); URLs are resolved by Vite via static ?url imports. */

import appUrl from './config/app.config.json?url'
import sourcesUrl from './config/sources.json?url'
import aliasesUrl from './config/aliases.json?url'
import rulesUrl from './config/status-rules.json?url'
import tpUrl from './config/talking-points.json?url'
import refsUrl from './config/references.json?url'
import faRefUrl from './config/reference/fa-metrics.json?url'
import faThrUrl from './config/reference/fa-thresholds.json?url'
import spRefUrl from './config/reference/sp-reference.json?url'
import slurUrl from './config/reference/sp-slur.json?url'
import plrCtxUrl from './config/reference/plr-context.json?url'
import pdNormsUrl from './config/reference/pd-norms.json?url'

export const FILES = {
  app: appUrl,
  sources: sourcesUrl,
  aliases: aliasesUrl,
  rules: rulesUrl,
  tp: tpUrl,
  refs: refsUrl,
  faRef: faRefUrl,
  faThr: faThrUrl,
  spRef: spRefUrl,
  slur: slurUrl,
  plrCtx: plrCtxUrl,
  pdNorms: pdNormsUrl,
}

async function getJSON(url) {
  let last
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { cache: 'no-cache' })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return await r.json()
    } catch (e) {
      last = e
      await new Promise((res) => setTimeout(res, 200 * (i + 1)))
    }
  }
  throw new Error(`Cannot load ${url}: ${last.message}`)
}

/**
 * Load the config bundle.
 * @returns {Promise<{app:object,sources:object,aliases:Record<string,string>,rules:object,tp:object,refs:object,faRef:object,faThr:object,spRef:object,slur:object,plrCtx:object,pdNorms:object}>}
 */
export async function loadConfig() {
  const out = {}
  await Promise.all(
    Object.entries(FILES).map(async ([k, url]) => {
      out[k] = await getJSON(url)
    }),
  )
  out.aliases = out.aliases.aliases || {}
  return out
}
