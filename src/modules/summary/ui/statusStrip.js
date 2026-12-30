/** Four-tile status strip + synthesis sentence (spec 7.7). */
import { h } from '../util/dom.js';
import { headline, confidenceNote } from '../interpret/status.js';
import { synthesise } from '../interpret/synthesis.js';

const ORDER = [['FA', 'F'], ['PD', 'A'], ['SP', 'S'], ['PLR', '+']];

/**
 * Status label element: icon + text (colour never carries meaning alone).
 * @param {string} status @param {object} rules status-rules.json
 * @param {string} [label] record's own label (e.g. "Not done"), replaces the rules label
 * @returns {HTMLElement}
 */
export function statusLabel(status, rules, label) {
  return h('span', { class: `stat ${status}` }, `${rules.icons[status]} ${label || rules.labels[status]}`);
}

/**
 * Render the strip.
 * @param {object} c CombinedCase @param {object} C config bundle @param {(test:string)=>void} onChip
 * @returns {HTMLElement}
 */
export function renderStrip(c, C, onChip) {
  const chips = ORDER.map(([t, letter]) => {
    const r = c.selected[t];
    const name = C.sources.chipLabels[t];
    const note = confidenceNote(r);
    // Skipped / not scored (grey): the chip and note say it all, so the card
    // drops the headline line (still read out in the aria-label and the PDF).
    const showHeadline = !(note && r.status === 'unable');
    return h('button', {
      class: `chip ${r.status}`, type: 'button', onclick: () => onChip(t),
      'aria-label': `${name}: ${r.statusLabel || C.rules.labels[r.status]}. ${headline(r, C)}.${note ? ` ${note}.` : ''} Go to panel.`
    },
      h('span', { class: 'k' }, letter === '+' ? `${name} \u00b7 ADJUNCT` : `${letter} \u00b7 ${name}`),
      h('span', { class: 's' }, `${C.rules.icons[r.status]} ${r.statusLabel || C.rules.labels[r.status]}`),
      showHeadline ? h('span', { class: 'h' }, headline(r, C)) : null,
      note ? h('span', { class: 'n' }, note) : null);
  });
  const s = synthesise(c, C);
  return h('section', { class: 'strip', 'aria-label': 'Status overview' }, chips,
    h('div', { class: 'synth', role: 'note' }, s.sentence, h('small', null, s.suffix)));
}
