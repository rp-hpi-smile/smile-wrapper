/**
 * SMILE-FA — ui/test.js  (T-16 test screen controller)
 *
 * Runs the S3 test screen: reuses the camera + landmarker from setup, drives the
 * ProtocolRunner, draws the overlay, updates the phase list / countdown ring /
 * quality meter, feeds the emotion sampler, and buffers per-frame samples with
 * quality + primitives for end-of-test analysis.
 *
 * @module ui/test
 */

import { Overlay } from './overlay.js';
import { ProtocolRunner } from '../protocol/runner.js';
import { frameQuality } from '../engine/quality.js';
import { buildHeadFrame } from '../engine/headframe.js';
import { computeFramePrimitives } from '../engine/frameMetrics.js';
import { sampleLuminance } from '../vision/luminance.js';
import { firstFailingCheck, PAUSE_REASONS } from './hints.js';

/** 3-2-1 before the protocol resumes after a pause (UI flow, not a threshold). */
const RESUME_COUNTDOWN_MS = 3000;
/** Pauses shorter than this resume at once, without the overlay or 3-2-1. */
const PAUSE_OVERLAY_AFTER_MS = 600;
// Bundled by Vite so the URLs resolve in the Vue wrapper (a relative 'assets/...' path would not).
import restSvg from '../../assets/pictograms/rest.svg';
import browSvg from '../../assets/pictograms/brow.svg';
import eyeSvg from '../../assets/pictograms/eye.svg';
import smileSvg from '../../assets/pictograms/smile.svg';
import puckerSvg from '../../assets/pictograms/pucker.svg';
import snarlSvg from '../../assets/pictograms/snarl.svg';

const PICTOGRAMS = { rest: restSvg, brow: browSvg, eye: eyeSvg, smile: smileSvg, pucker: puckerSvg, snarl: snarlSvg };

export class TestController {
  /**
   * @param {object} deps
   * @param {HTMLVideoElement} deps.video
   * @param {HTMLCanvasElement} deps.overlayCanvas
   * @param {import('../camera.js').CameraSource} deps.camera
   * @param {import('../vision/landmarker.js').Landmarker} deps.landmarker
   * @param {object} deps.cfg { landmarks, thresholds, protocol }
   * @param {object} deps.i18n { t }
   * @param {(text:string)=>void} deps.speak
   * @param {boolean} deps.assisted
   * @param {(sample:object)=>void} [deps.onEmotionFrame]
   * @param {(result buffers:object)=>void} deps.onComplete
   */
  constructor(deps) {
    this.d = deps;
    this.overlay = new Overlay(deps.overlayCanvas, deps.cfg.landmarks);
    this._fpsEma = 0;
    this._lastT = -1;
    this.runner = null;
    this._pauseTimer = 0;
    this._pauseReason = null;
    // Diagnostics only (never exported): per-phase wall time and paused time by
    // check, so a long phase can be explained. See window.__smileFaPhaseTiming.
    this._timing = [];
    this._pauseSeg = null;
  }

  start() {
    const { video, camera, landmarker, cfg, i18n, speak } = this.d;

    this.runner = new ProtocolRunner({
      protocol: cfg.protocol,
      thresholds: cfg.thresholds,
      landmarksCfg: cfg.landmarks,
      skipOptional: !this.d.assisted, // self-screen skips optional P7/P8
      speak,
      t: i18n.t,
      onPhase: (phase, idx, total) => { this._timePhase(phase); this._renderPhaseList(phase, idx, total); },
      onTick: (remainMs, phase) => this._renderCountdown(remainMs, phase),
      onInstruction: (text) => { const el = document.getElementById('instruction'); if (el) el.textContent = text; this._setPictogram(); },
      onPauseState: (paused, reason) => this._renderPause(paused, reason),
      onResumeCountdown: (n) => this._renderResumeCountdown(n),
      resumeCountdownMs: RESUME_COUNTDOWN_MS,
      resumeCountdownAfterMs: PAUSE_OVERLAY_AFTER_MS,
      onComplete: (buffers) => { this._timePhase(null); camera.stop(); this.d.onComplete(buffers); },
    });

    this._buildPhaseList();
    this.runner.start();
    camera.loop((now) => this._onFrame(now));
  }

  _onFrame(now) {
    const { video, landmarker, cfg } = this.d;
    if (this._lastT > 0) {
      const dt = now - this._lastT;
      if (dt > 0) { const fps = 1000 / dt; this._fpsEma = this._fpsEma ? this._fpsEma * 0.85 + fps * 0.15 : fps; }
    }
    this._lastT = now;

    let result;
    try { result = landmarker.detect(video, now); }
    catch { return; }

    const has = result.faceLandmarks && result.faceLandmarks.length > 0;
    const lm = has ? result.faceLandmarks[0] : null;
    this.overlay.sync(video);
    this.overlay.draw(lm);

    if (this.d.onEmotionFrame) this.d.onEmotionFrame({ now, phase: this._currentPhaseId() });

    const pose = has ? landmarker.pose(result) : null;
    const lum = sampleLuminance(video);
    const w = video.videoWidth, h = video.videoHeight;

    let faceWidthPx = 0, iodPx = 0, prim = null, blendshapes = [], bsIndex = landmarker.bsIndex;
    if (has) {
      const tr = cfg.landmarks.points.tragion_contour;
      faceWidthPx = Math.hypot((lm[tr.R].x - lm[tr.L].x) * w, (lm[tr.R].y - lm[tr.L].y) * h);
      const irisR = cfg.landmarks.points.iris_centre.R, irisL = cfg.landmarks.points.iris_centre.L;
      iodPx = Math.hypot((lm[irisR].x - lm[irisL].x) * w, (lm[irisR].y - lm[irisL].y) * h);
      const hf = buildHeadFrame(lm, w, h, cfg.landmarks);
      blendshapes = landmarker.blendshapeArray(result);
      prim = computeFramePrimitives(hf, cfg.landmarks, blendshapes, bsIndex);
    }

    const q = frameQuality({
      faceDetected: has,
      faceCount: has ? result.faceLandmarks.length : 0,
      yawDeg: pose ? pose.yaw : 90,
      pitchDeg: pose ? pose.pitch : 90,
      rollDeg: pose ? pose.roll : 90,
      faceWidthPx, iodPx,
      luminanceMean: lum.mean,
      lightingSideRatio: lum.sideRatio,
      fps: this._fpsEma || 30,
      occlusion: false,
    }, cfg.thresholds);

    this._renderQuality(q);

    if (this.runner) {
      this.runner.onFrame(now, {
        valid: q.valid && has,
        // Which check is failing, for the pause overlay (UI only).
        pauseReason: has ? firstFailingCheck(q.hardFails) || 'quality' : 'face',
        prim,
        blendshapes,
        bsIndex,
        q: q.values, // stored for Q17 aggregate
      });
    }
  }

  _currentPhaseId() {
    if (!this.runner || this.runner.idx < 0) return null;
    return this.runner.phases[this.runner.idx]?.id ?? null;
  }

  _buildPhaseList() {
    const ol = document.getElementById('phase-list');
    if (!ol) return;
    ol.innerHTML = '';
    for (const p of this.runner.phases) {
      const li = document.createElement('li');
      li.dataset.phase = p.id;
      li.textContent = this.d.i18n.t(p.i18n);
      ol.appendChild(li);
    }
  }

  _renderPhaseList(phase, idx) {
    document.querySelectorAll('#phase-list li').forEach((li, i) => {
      li.classList.toggle('is-active', i === idx);
      li.classList.toggle('is-done', i < idx);
    });
  }

  _renderCountdown(remainMs, phase) {
    const ring = document.getElementById('countdown-ring');
    if (ring) ring.textContent = String(Math.ceil(remainMs / 1000));
  }

  /**
   * Large overlay on the camera stage naming the check that paused the test
   * and what to do. Shown only if the pause lasts PAUSE_OVERLAY_AFTER_MS, so
   * one-frame blips do not flash it. The instruction bar is left as it is.
   */
  _renderPause(paused, reason) {
    this._timePause(paused ? reason : null);
    const box = document.getElementById('pause-overlay');
    if (!box) return;
    if (!paused) {
      clearTimeout(this._pauseTimer);
      this._pauseTimer = 0;
      this._pauseReason = null;
      box.hidden = true;
      box.dataset.mode = '';
      return;
    }
    this._pauseReason = reason;
    const info = PAUSE_REASONS[reason] || { title: 'Paused', action: 'Look straight at the screen' };
    const title = box.querySelector('.fa-pause__title');
    const action = box.querySelector('.fa-pause__action');
    if (title) title.textContent = info.title;
    if (action) action.textContent = info.action;
    box.dataset.reason = reason;
    box.dataset.mode = 'paused';
    if (box.hidden && !this._pauseTimer) {
      this._pauseTimer = setTimeout(() => {
        this._pauseTimer = 0;
        if (this._pauseReason) box.hidden = false;
      }, PAUSE_OVERLAY_AFTER_MS);
    }
  }

  /** Close the current pause segment and open one for `reason` (null = running). */
  _timePause(reason) {
    const now = performance.now();
    const cur = this._timing[this._timing.length - 1];
    if (this._pauseSeg && cur) {
      const k = this._pauseSeg.reason;
      cur.pausedMs[k] = Math.round((cur.pausedMs[k] || 0) + now - this._pauseSeg.t0);
    }
    this._pauseSeg = reason ? { reason, t0: now } : null;
  }

  /** Start timing `phase` (null = protocol finished); log the table at the end. */
  _timePhase(phase) {
    const now = performance.now();
    const reason = this._pauseSeg && this._pauseSeg.reason;
    if (reason) this._timePause(null);
    const prev = this._timing[this._timing.length - 1];
    if (prev && prev.wallMs == null) {
      prev.wallMs = Math.round(now - prev.t0);
      prev.repeated = !!(this.runner && this.runner.repeatUsed[prev.phase]);
    }
    if (phase) {
      this._timing.push({ phase: phase.id, t0: now, wallMs: null, pausedMs: {}, repeated: false });
      if (reason) this._timePause(reason);
    } else {
      window.__smileFaPhaseTiming = this._timing;
      console.info('[smilefa] phase timing (wall ms, paused ms by check, repeated):', this._timing);
    }
  }

  /** The check passes again: show 3-2-1 until the protocol resumes. */
  _renderResumeCountdown(secondsLeft) {
    if (this._pauseSeg && this._pauseSeg.reason !== 'countdown') this._timePause('countdown');
    const box = document.getElementById('pause-overlay');
    if (!box) return;
    const count = box.querySelector('.fa-pause__count');
    const text = String(secondsLeft);
    if (box.dataset.mode !== 'countdown') {
      box.dataset.mode = 'countdown';
      const title = box.querySelector('.fa-pause__title');
      const action = box.querySelector('.fa-pause__action');
      if (title) title.textContent = 'Hold still';
      if (action) action.textContent = 'Resuming in';
    }
    if (count && count.textContent !== text) count.textContent = text;
    box.hidden = false;
  }

  _renderQuality(q) {
    const fill = document.getElementById('quality-fill');
    if (!fill) return;
    // Rough live quality proxy: fraction of gates passing.
    const total = 6;
    const bad = new Set([...q.hardFails, ...q.warns]).size;
    const pct = Math.max(0, Math.round(((total - bad) / total) * 100));
    fill.style.width = pct + '%';
    fill.style.background = pct > 75 ? 'var(--green)' : pct > 50 ? 'var(--amber)' : 'var(--red)';
  }

  _setPictogram() {
    const img = document.getElementById('pictogram');
    if (!img) return;
    const id = this._currentPhaseId();
    const map = { P1: 'rest', P2: 'brow', P3: 'eye', P4: 'eye', P5: 'smile', P6: 'pucker', P7: 'snarl', P8: 'smile', P9: 'rest' };
    const name = map[id] || 'rest';
    img.src = PICTOGRAMS[name] || PICTOGRAMS.rest;
  }
}
