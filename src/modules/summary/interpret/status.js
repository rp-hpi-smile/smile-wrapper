/** Per-test status on the 4-level scale (spec 8.1). Uses each source app's OWN flags; only the PLR anisocoria rule is new. Pure. */

/** Speech sessions the source app did not score (draft script / no transcription). */
export const SP_NOT_SCORED_TEXT = {
  draft_language: 'Not scored - language not validated',
  no_transcription: 'Not scored - no transcription'
};
const spNotScored = d => d.scoreStatus === 'not_scored';
/** Card / panel label for a Speech session the module did not score (shown instead of "Unable to assess"). */
export const SP_NOT_SCORED_LABEL = 'Not scored';
const spNotScoredText = d => SP_NOT_SCORED_TEXT[d.scoreReason] || SP_NOT_SCORED_TEXT.draft_language;

/** PLR sessions the operator skipped (device without LED control). */
export const PLR_NOT_DONE_LABEL = 'Not done';
export const PLR_NOT_DONE_TEXT = { no_light_control: 'Not done - no light control' };
const plrNotDone = d => d.runStatus === 'not_done';

/**
 * Compute status for one canonical record.
 * @param {{test:string, data:object}} rec
 * @param {object} rules config/status-rules.json
 * @returns {{status:'within'|'borderline'|'flagged'|'unable', reason:string, dashboardRule?:boolean, label?:string}}
 *   label: optional display text replacing the status label (e.g. "Not done").
 */
export function computeStatus(rec, rules) {
  const d = rec.data;
  switch (rec.test) {
    case 'FA': {
      const r = rules.FA, c = d.composites;
      if (c.indicator === 'unable') return { status: 'unable', reason: 'Source app: unable to assess' };
      if (d.q17 !== null && d.q17 < r.unableQualityBelow) return { status: 'unable', reason: `Quality ${d.q17} is below ${r.unableQualityBelow}` };
      const s = r.indicatorMap[c.indicator];
      return s ? { status: s, reason: `Source app indicator: ${c.indicator}` } : { status: 'unable', reason: 'No indicator recorded' };
    }
    case 'SP': {
      const r = rules.SP;
      // Not scored by the Speech module: grey, never counted as flagged.
      if (spNotScored(d)) return { status: 'unable', reason: spNotScoredText(d), label: SP_NOT_SCORED_LABEL };
      if (d.deviationIndex === null) return { status: 'unable', reason: 'No deviation index' };
      if (d.paramsMissing) return { status: 'unable', reason: 'Parameters tab rows missing' };
      if (d.deviationIndex >= r.flaggedAtOrAbove) return { status: 'flagged', reason: `Deviation index ${d.deviationIndex} (multiple outside)` };
      if (d.deviationIndex >= r.borderlineAtOrAbove) return { status: 'borderline', reason: `Deviation index ${d.deviationIndex} (borderline)` };
      return { status: 'within', reason: `Deviation index ${d.deviationIndex} (within)` };
    }
    case 'PLR': {
      const r = rules.PLR;
      // Skipped: grey like "unable", shown as "Not done", never counted as flagged.
      if (plrNotDone(d)) return { status: 'unable', reason: PLR_NOT_DONE_TEXT[d.runReason] || PLR_NOT_DONE_LABEL, label: PLR_NOT_DONE_LABEL };
      if (d.unreliable === true || r.unableIndicators.includes(d.indicator) || d.stimulusDelivered === false) {
        return { status: 'unable', reason: d.unreliable ? 'Session unreliable' : d.stimulusDelivered === false ? 'Stimulus not delivered' : 'Insufficient data' };
      }
      if (r.flaggedIndicators.includes(d.indicator)) return { status: 'flagged', reason: 'Source app indicator: asymmetric' };
      if (d.indicator === 'symmetric') {
        if (d.anisocoriaMm !== null && d.anisocoriaMm > r.anisocoriaBorderlineAboveMm) {
          return { status: 'borderline', reason: `Symmetric, but resting pupils differ by ${d.anisocoriaMm.toFixed(1)} mm (${r.anisocoriaRuleLabel})`, dashboardRule: true };
        }
        return { status: 'within', reason: 'Source app indicator: symmetric' };
      }
      return { status: 'unable', reason: 'No indicator recorded' };
    }
    case 'PD': {
      const r = rules.PD;
      if (r.unableClassifications.includes(d.classification) || r.unableQualities.includes(d.quality)) return { status: 'unable', reason: 'Quality or classification: unable to assess' };
      if (r.flaggedClassifications.includes(d.classification)) return { status: 'flagged', reason: `Source app classification: ${d.classification}` };
      if (r.borderlineClassifications.includes(d.classification) || d.norms.anyOutside === true) return { status: 'borderline', reason: d.norms.anyOutside === true && !r.borderlineClassifications.includes(d.classification) ? 'An indicator is outside its reference range' : `Source app classification: ${d.classification}` };
      if (r.withinClassifications.includes(d.classification)) return { status: 'within', reason: 'No significant drift' };
      return { status: 'unable', reason: 'No classification recorded' };
    }
    default: return { status: 'unable', reason: 'Unknown test' };
  }
}

/** Short note per Speech not-scored reason (09). */
export const SP_NOT_SCORED_NOTE = { draft_language: 'Language not validated', no_transcription: 'No transcription' };
/** Pupil skipped: the device could not switch the camera light (09). */
export const PLR_NOT_DONE_NOTE = 'Device cannot control light';
/** Pronator frame-rate or quality warning (09). */
export const PD_LOW_CONFIDENCE_NOTE = 'Low frame rate - repeat advised';

/**
 * One-line confidence note for a status card, from the module's reported state
 * (display only, no effect on the status). Null when there is nothing to say.
 * @param {{test:string, data:object}} rec
 * @returns {string|null}
 */
export function confidenceNote(rec) {
  const d = rec && rec.data;
  if (!d) return null;
  switch (rec.test) {
    case 'SP': return spNotScored(d) ? SP_NOT_SCORED_NOTE[d.scoreReason] || SP_NOT_SCORED_NOTE.draft_language : null;
    case 'PLR': return plrNotDone(d) ? PLR_NOT_DONE_NOTE : null;
    case 'PD': return (d.analysis && d.analysis.belowMin === true) || d.quality === 'low' ? PD_LOW_CONFIDENCE_NOTE : null;
    default: return null;
  }
}

/**
 * One-line headline result for status chips and the PDF summary table.
 * @param {{test:string,data:object}} rec @param {{pdNorms:object}} ref
 * @returns {string}
 */
export function headline(rec, ref) {
  const d = rec.data;
  switch (rec.test) {
    case 'FA': {
      const f = d.composites;
      return `SMILE-FAI ${f.FAI === null ? '\u2014' : Math.round(f.FAI)}/100 \u00b7 pattern ${f.pattern || '\u2014'}`;
    }
    case 'SP': return spNotScored(d) ? spNotScoredText(d) : `Deviation index ${d.deviationIndex === null ? '\u2014' : Math.round(d.deviationIndex)}/100`;
    case 'PLR': if (plrNotDone(d)) return PLR_NOT_DONE_TEXT[d.runReason] || PLR_NOT_DONE_LABEL;
      return `${d.indicator || '\u2014'} \u00b7 score ${d.asymmetryScore === null ? '\u2014' : d.asymmetryScore.toFixed(1)} / ${d.asymmetryThreshold ?? '\u2014'}`;
    case 'PD': return (ref.pdNorms.classificationLabels[d.classification]) || d.classification || '\u2014';
    default: return '';
  }
}
