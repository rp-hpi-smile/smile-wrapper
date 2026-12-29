/**
 * PostCSS plugin: scope each embedded module's stylesheet to its root element.
 *
 * Every selector in a CSS file under src/modules/<name>/ is prefixed with
 * :where(.smile-module-<name>) so module rules cannot reach the hub side menu
 * or other views. :where() adds no specificity, so the wrapper's existing
 * overrides keep winning exactly as before.
 *
 *  - `:root` becomes the module root itself (module tokens stay available).
 *  - `html` / `body` rules become the module root too, but keep only inherited
 *    typography/colour and background declarations: their sizing, margins and
 *    scroll settings would otherwise fight the hub layout.
 *  - `body::before` decorations (fixed full-screen grids) are dropped; the hub
 *    draws one shared background behind every module.
 *  - Selectors listed in GLOBAL stay unscoped (elements a module appends to
 *    <body>, outside its root).
 *  - @keyframes / @font-face contents are left alone.
 */

const MODULES = ['smilefa', 'speech', 'plr', 'pronator', 'summary']
const PDF_DIR = /[\\/]src[\\/]modules[\\/]summary[\\/]export[\\/]pdf[\\/]/

// Elements the module appends to document.body (so they sit outside its root).
const GLOBAL = {
  speech: [/^\.toast\b/],
}

// Declarations kept when an html/body rule is moved onto the module root.
const ROOT_KEEP =
  /^(color|color-scheme|font|font-family|font-size|font-weight|font-synthesis|line-height|letter-spacing|text-rendering|-webkit-font-smoothing|-moz-osx-font-smoothing|background|background-color|background-image|background-size|background-position|background-repeat)$/

function moduleOf(file) {
  if (!file || PDF_DIR.test(file)) return null
  const m = /[\\/]src[\\/]modules[\\/]([a-z]+)[\\/]/.exec(file)
  return m && MODULES.includes(m[1]) ? m[1] : null
}

function inKeyframesOrFontFace(rule) {
  for (let p = rule.parent; p; p = p.parent) {
    if (p.type === 'atrule' && /(^|-)keyframes$|^font-face$/.test(p.name)) return true
  }
  return false
}

// Leading `html`, `body` or `:root` compound (e.g. "body", "html.x", "body::before").
const ROOT_SEL = /^(html|body|:root)(?![\w-])/

export default function smileScope() {
  return {
    postcssPlugin: 'smile-scope',
    Once(root, { result }) {
      const name = moduleOf(root.source?.input?.file || result.opts.from)
      if (!name) return
      const scope = `:where(.smile-module-${name})`
      const globals = GLOBAL[name] || []

      root.walkRules((rule) => {
        if (inKeyframesOrFontFace(rule)) return
        let touchesRoot = false
        let drop = false
        const selectors = rule.selectors.map((sel) => {
          const s = sel.trim()
          if (globals.some((re) => re.test(s))) return s
          const m = ROOT_SEL.exec(s)
          if (m) {
            const rest = s.slice(m[0].length)
            if (m[1] !== ':root') {
              touchesRoot = true
              if (/^::?before\b|^::?after\b/.test(rest)) drop = true
            }
            return scope + rest
          }
          return `${scope} ${s}`
        })
        if (drop) {
          rule.remove()
          return
        }
        rule.selectors = [...new Set(selectors)]
        if (touchesRoot) {
          rule.walkDecls((d) => {
            if (!d.prop.startsWith('--') && !ROOT_KEEP.test(d.prop)) d.remove()
          })
          if (!rule.nodes.length) rule.remove()
        }
      })
    },
  }
}
smileScope.postcss = true
