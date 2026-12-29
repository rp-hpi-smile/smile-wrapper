// Read the shared design tokens (src/styles/smile-tokens.css) from JavaScript,
// for canvas drawing and chart libraries that cannot use CSS var() directly.
// Values are read from the document at call time.

function readVar(name) {
  if (typeof document === 'undefined') return ''
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

/**
 * A token colour as a canvas/Chart.js colour string.
 * @param {'bg'|'surface'|'surface-2'|'cyan'|'orange'|'green'|'amber'|'red'|'text'|'muted'} name
 * @param {number} [alpha] 0..1; omit for the solid colour
 * @returns {string} e.g. 'rgba(0, 229, 255, 0.3)'; '' when the tokens are not loaded
 */
export function smileColor(name, alpha) {
  const rgb = readVar(`--smile-${name}-rgb`)
  if (!rgb) return ''
  const [r, g, b] = rgb.split(/\s+/)
  return alpha === undefined ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`
}

/**
 * A token font stack, for canvas `ctx.font` or chart font options.
 * @param {'display'|'body'|'mono'} kind
 * @returns {string} e.g. "'Exo 2', system-ui, sans-serif"
 */
export function smileFont(kind) {
  return readVar(`--smile-${kind}`) || 'sans-serif'
}
