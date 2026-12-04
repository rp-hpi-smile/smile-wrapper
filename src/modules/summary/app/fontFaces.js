// @font-face rules for the Summary module. Font URLs come from Vite `?url`
// imports so they resolve correctly (base-aware) in both dev and build, even
// when the CSS is injected as a <style> string.
import orbitron400 from '../vendor/fonts/Orbitron-400.woff2?url'
import orbitron500 from '../vendor/fonts/Orbitron-500.woff2?url'
import orbitron700 from '../vendor/fonts/Orbitron-700.woff2?url'
import orbitron900 from '../vendor/fonts/Orbitron-900.woff2?url'
import exo300 from '../vendor/fonts/Exo2-300.woff2?url'
import exo400 from '../vendor/fonts/Exo2-400.woff2?url'
import exo500 from '../vendor/fonts/Exo2-500.woff2?url'
import exo600 from '../vendor/fonts/Exo2-600.woff2?url'
import exo700 from '../vendor/fonts/Exo2-700.woff2?url'

export const fontFacesCss = `
  @font-face{font-family:'Orbitron';font-style:normal;font-weight:400;font-display:swap;src:url('${orbitron400}') format('woff2');}
  @font-face{font-family:'Orbitron';font-style:normal;font-weight:500;font-display:swap;src:url('${orbitron500}') format('woff2');}
  @font-face{font-family:'Orbitron';font-style:normal;font-weight:700;font-display:swap;src:url('${orbitron700}') format('woff2');}
  @font-face{font-family:'Orbitron';font-style:normal;font-weight:900;font-display:swap;src:url('${orbitron900}') format('woff2');}
  @font-face{font-family:'Exo 2';font-style:normal;font-weight:300;font-display:swap;src:url('${exo300}') format('woff2');}
  @font-face{font-family:'Exo 2';font-style:normal;font-weight:400;font-display:swap;src:url('${exo400}') format('woff2');}
  @font-face{font-family:'Exo 2';font-style:normal;font-weight:500;font-display:swap;src:url('${exo500}') format('woff2');}
  @font-face{font-family:'Exo 2';font-style:normal;font-weight:600;font-display:swap;src:url('${exo600}') format('woff2');}
  @font-face{font-family:'Exo 2';font-style:normal;font-weight:700;font-display:swap;src:url('${exo700}') format('woff2');}
`
