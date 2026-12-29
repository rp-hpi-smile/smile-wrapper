/**
 * SMILE-FA — ui/hints.js
 *
 * Plain-language actions for failing quality checks, derived only from the
 * hard-fail list that engine/quality.js frameQuality() already returns. No
 * checks or thresholds live here.
 *
 * @module ui/hints
 */

/**
 * Setup checklist rows (in on-screen order) and the Q-codes that drive them.
 * Shared with ui/setup.js so the checklist and the hint always agree.
 */
export const GATE_MAP = {
  face: ['Q01', 'Q02'],
  distance: ['Q06'],
  pose: ['Q03', 'Q04', 'Q05'],
  lighting: ['Q08'],
  lighting_balance: ['Q09'],
  fps: ['Q12'],
};

const GATE_ORDER = Object.keys(GATE_MAP);

/** One action per failing check, shown under the camera on the setup screen. */
export const SETUP_ACTIONS = {
  face: 'Move your face into the oval',
  faces: 'Only one face in view, please',
  // Q06 only has a minimum face width (too far away), so there is no
  // "too close" case to report.
  distance: 'Move closer',
  pose: 'Look straight at the screen',
  lighting: 'More light on the face, please',
  lighting_balance: 'Light is stronger on one side - turn to face the light',
  fps: 'Close other apps, then try again',
};

/** Test-screen pause overlay: what caused the pause and what to do. */
export const PAUSE_REASONS = {
  face: { title: 'Face not found', action: 'Look straight at the screen' },
  faces: { title: 'More than one face', action: 'Only one face in view, please' },
  distance: { title: 'Too far away', action: 'Move closer' },
  pose: { title: 'Face turned away', action: 'Look straight at the screen' },
  lighting: { title: 'Not enough light', action: 'More light on the face, please' },
  lighting_balance: {
    title: 'Uneven lighting',
    action: 'Light is stronger on one side - turn to face the light',
  },
  fps: { title: 'Camera too slow', action: 'Close other apps, then try again' },
};

/**
 * The first failing check in checklist order, or null when all pass.
 * "face" is split into "face" (no face, Q01) and "faces" (Q02 without Q01,
 * i.e. more than one face).
 * @param {string[]} hardFails Q-codes from frameQuality()
 * @returns {string|null}
 */
export function firstFailingCheck(hardFails) {
  const fails = new Set(hardFails || []);
  for (const gate of GATE_ORDER) {
    if (!GATE_MAP[gate].some((c) => fails.has(c))) continue;
    if (gate === 'face' && !fails.has('Q01')) return 'faces';
    return gate;
  }
  return null;
}
