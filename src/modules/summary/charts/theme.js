import { smileColor, smileFont } from '../../../styles/smileTokens.js'
/** Chart themes: SMILE TRON (screen) and the light print palette (PDF). Charts take a theme object, never read the DOM. */

/** Screen theme (spec 7.1). */
export const darkTheme = {
  name: 'dark', print: false,
  bg: 'transparent', text: smileColor('text'), muted: smileColor('muted'), grid: smileColor('cyan', 0.07), axis: smileColor('cyan', 0.18),
  left: smileColor('cyan'), right: smileColor('orange'), leftFill: smileColor('cyan', 0.75), rightFill: smileColor('orange', 0.8),
  green: smileColor('green'), yellow: smileColor('amber'), red: smileColor('red'), grey: smileColor('muted'), needle: '#ffffff',
  band: smileColor('green', 0.1), stim: smileColor('amber', 0.12), surface: smileColor('surface'),
  font: smileFont('body'), head: smileFont('display'),
  emotion: { neutral: smileColor('muted'), happy: smileColor('green'), sad: '#4d7cff', angry: smileColor('red'), fearful: '#b061ff', disgusted: '#9acd32', surprised: '#7fe9ff' }
};

/** Print theme (spec 9.1): white background, darker L/R hues for contrast. */
export const printTheme = {
  name: 'print', print: true,
  bg: '#ffffff', text: '#1f2937', muted: '#4b5563', grid: 'rgba(11,37,69,0.10)', axis: 'rgba(11,37,69,0.35)',
  left: '#0096b4', right: '#e05e00', leftFill: 'rgba(0,150,180,0.85)', rightFill: 'rgba(224,94,0,0.85)',
  green: '#1b873f', yellow: '#b7791f', red: '#c0392b', grey: '#6b7280', needle: '#0b2545',
  band: 'rgba(27,135,63,0.10)', stim: 'rgba(183,121,31,0.15)', surface: '#ffffff',
  font: 'Helvetica, Arial, sans-serif', head: 'Helvetica, Arial, sans-serif',
  emotion: { neutral: '#9ca3af', happy: '#1b873f', sad: '#3b5bdb', angry: '#c0392b', fearful: '#8e44ad', disgusted: '#6b8e23', surprised: '#0096b4' }
};

/**
 * Shared Chart.js base options for a theme.
 * @param {object} t theme @param {boolean} [staticRender] true for off-screen PDF rendering
 * @returns {object}
 */
export function baseOptions(t, staticRender = false) {
  return {
    responsive: !staticRender, maintainAspectRatio: false, animation: staticRender ? false : { duration: 350 },
    devicePixelRatio: staticRender ? 2 : undefined,
    color: t.text, font: { family: t.font },
    plugins: {
      legend: { labels: { color: t.text, font: { family: t.font, size: 11 }, boxWidth: 12 } },
      tooltip: { backgroundColor: t.print ? '#fff' : smileColor('surface-2'), titleColor: t.print ? '#0b2545' : smileColor('cyan'), bodyColor: t.text, borderColor: t.axis, borderWidth: 1 }
    }
  };
}

/**
 * Axis style for a theme.
 * @param {object} t @param {object} [extra]
 * @returns {object}
 */
export function axis(t, extra = {}) {
  return {
    grid: { color: t.grid }, border: { color: t.axis },
    ticks: { color: t.muted, font: { family: t.font, size: 10 } },
    title: { color: t.muted, font: { family: t.font, size: 10 }, display: !!(extra.title && extra.title.text), ...(extra.title || {}) },
    ...Object.fromEntries(Object.entries(extra).filter(([k]) => k !== 'title'))
  };
}

/** Chart.js global, checked at use time. @returns {any} */
export function ChartLib() {
  if (!globalThis.Chart) throw new Error('Chart.js not loaded');
  return globalThis.Chart;
}

/**
 * Diagonal hatch fill for "not performed" bars.
 * @param {object} t theme
 * @returns {CanvasPattern|string}
 */
export function hatch(t) {
  try {
    const c = document.createElement('canvas'); c.width = c.height = 8;
    const g = c.getContext('2d');
    g.strokeStyle = t.grey; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, 8); g.lineTo(8, 0); g.stroke();
    return g.createPattern(c, 'repeat');
  } catch { return t.grey; }
}
