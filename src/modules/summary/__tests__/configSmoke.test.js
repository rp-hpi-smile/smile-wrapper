import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, extname, resolve } from 'node:path'
import { FILES } from '../config.js'

// Vitest runs with the repo root as cwd; import.meta.url is not a file: URL under jsdom.
const summaryDir = resolve(process.cwd(), 'src/modules/summary')

function walk(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    if (name === '__tests__' || name === 'node_modules') continue
    const p = join(dir, name)
    if (statSync(p).isDirectory()) out.push(...walk(p))
    else out.push(p)
  }
  return out
}

describe('summary config resolution smoke test', () => {
  // Validates: Requirements 8.4
  it('resolves all 12 FILES entries to non-empty URL strings', () => {
    const entries = Object.entries(FILES)
    expect(entries).toHaveLength(12)
    for (const [key, url] of entries) {
      expect(typeof url, key).toBe('string')
      expect(url.length, key).toBeGreaterThan(0)
    }
  })

  // Validates: Requirements 7.2
  it('has no file under src/modules/summary importing router.js', () => {
    const importRe =
      /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"][^'"]*router(?:\.js)?['"]/
    const offenders = walk(summaryDir)
      .filter((f) => ['.js', '.mjs', '.vue', '.ts'].includes(extname(f)))
      .filter((f) => importRe.test(readFileSync(f, 'utf8')))
    expect(offenders).toEqual([])
  })
})
