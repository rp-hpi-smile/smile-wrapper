/**
 * PostCSS plugin: no font size below 12 px (SMILE minimum for operator labels).
 *
 * - `font-size: 10px` / `font: 700 10px …` become 12px.
 * - rem / em values below 0.75 (12 px at the 16 px base) become
 *   `max(<value>, 12px)`, so they still scale but never drop under 12 px.
 * Values built from var(), calc(), clamp() etc. are left alone.
 * The PDF export styles are excluded (print sizes are set for paper).
 */
const PDF_DIR = /[\\/]src[\\/]modules[\\/]summary[\\/]export[\\/]pdf[\\/]/
const MIN_PX = 12

function floorSize(value) {
  const v = value.trim()
  let m = /^(\d*\.?\d+)px$/.exec(v)
  if (m) return Number(m[1]) < MIN_PX ? `${MIN_PX}px` : null
  m = /^(\d*\.?\d+)(r?em)$/.exec(v)
  if (m) return Number(m[1]) * 16 < MIN_PX ? `max(${v}, ${MIN_PX}px)` : null
  return null
}

export default function smileFontFloor() {
  return {
    postcssPlugin: 'smile-font-floor',
    Declaration: {
      'font-size'(decl, { result }) {
        const file = decl.source?.input?.file || result.opts.from || ''
        if (PDF_DIR.test(file)) return
        const next = floorSize(decl.value)
        if (next) decl.value = next
      },
      font(decl, { result }) {
        const file = decl.source?.input?.file || result.opts.from || ''
        if (PDF_DIR.test(file)) return
        // size token of the shorthand: "<size>[/<line-height>] <family>"
        decl.value = decl.value.replace(/(^|\s)(\d*\.?\d+)px(?=\s*(\/|\s))/, (m, sp, n) =>
          Number(n) < MIN_PX ? `${sp}${MIN_PX}px` : m,
        )
      },
    },
  }
}
smileFontFloor.postcss = true
