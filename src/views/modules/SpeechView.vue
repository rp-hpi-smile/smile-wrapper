<template>
  <!-- .smile-module-speech: root that Speech's stylesheets are scoped to -->
  <div class="speech-shell smile-module-speech">
    <!-- Top navigation bar — mirrors speech/index.html structure -->
    <header class="topbar">
      <div class="topbar-in">
        <a
          class="brand"
          href="#"
          aria-label="SMILE Speech Signal Lab — home"
          @click.prevent="go('session')"
        >
          <b>SMILE</b>
          <span>
            <i>Speech Signal Lab</i>
            <small>Motor speech &amp; prosody measurement</small>
          </span>
        </a>
        <nav class="routes" aria-label="Primary">
          <a href="#" data-route="session" @click.prevent="go('session')">
            <span class="step">1</span> Session
          </a>
          <a href="#" data-route="record" @click.prevent="go('record')">
            <span class="step">2</span> Record
          </a>
          <a href="#" data-route="results" @click.prevent="go('results')">
            <span class="step">3</span> Results
          </a>
          <a href="#" data-route="method" @click.prevent="go('method')">
            <span class="step">4</span> Method
          </a>
        </nav>
      </div>
    </header>

    <!-- Emergency banner — always visible, in normal block flow below topbar -->
    <div class="emergency" role="alert">
      <div class="emergency-in">
        <div>
          <b>Not a stroke test and not a medical device.</b>
          This reports acoustic measurements and how far they sit from reference ranges. No
          threshold here is clinically validated. Sudden face droop, arm weakness or new speech
          difficulty — do not record.
        </div>
        <div class="call">Call 995 now</div>
      </div>
    </div>

    <!-- Route render target -->
    <main ref="mainRef" id="speech-main" tabindex="-1"></main>

    <!-- Polite live region for route-change announcements -->
    <div ref="liveRef" class="visually-hidden" aria-live="polite" aria-atomic="true"></div>
    <div class="visually-hidden" aria-live="assertive" aria-atomic="true"></div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { useCameraGuard } from '@/composables/useCameraGuard'
// Loaded as text and attached only while this view is mounted. A plain import
// leaks Speech's global rules (notably `canvas { background }`, which made the
// camera overlay canvases in later views opaque and hid the video).
import tokensCss from '@/modules/speech/src/styles/tokens.css?inline'
import appCss from '@/modules/speech/src/styles/app.css?inline'
import routesCss from '@/modules/speech/src/styles/routes.css?inline'
import { attachViewStyles } from '@/utils/viewStyles.js'
import { mountSpeech, destroySpeech, navigate } from '@/modules/speech/src/app/library.js'
import { setParticipant, setHostSession, resetSession } from '@/modules/speech/src/app/state.js'
import { SCRIPTS } from '@/modules/speech/src/data/scripts.js'
import { registerModuleReset } from '@/utils/newParticipant.js'
import { useSessionStore } from '@/stores/session.js'
import { ageFromStore, toSpeechSex, safeParticipantId } from '@/utils/participant.js'

// Releases every capture stream this view opened (here: the mic), including
// one that resolves after navigating away mid-permission-prompt.
useCameraGuard()

// Speech keeps its recordings and results in a singleton that outlives this view.
registerModuleReset('speech', resetSession)

// Attach during setup so the styles are present for the first render.
const detachStyles = attachViewStyles([tokensCss, appCss, routesCss], 'speech')
onUnmounted(detachStyles)

const mainRef = ref(null)
const liveRef = ref(null)
const sessionStore = useSessionStore()

async function go(name) {
  await navigate(name)
}

onMounted(async () => {
  // Pre-fill from the session store before the session route renders.
  // Speech's "Participant code" is the session full name, sanitized for
  // filenames (unsafe characters stripped); the stored value is not modified.
  // A whitespace-only (or non-string) name counts as empty and leaves the field unchanged.
  const fullName = typeof sessionStore.full_name === 'string' ? sessionStore.full_name.trim() : ''
  setParticipant({
    participant: safeParticipantId(fullName) || undefined,
    age: ageFromStore(sessionStore.age),
    sex: toSpeechSex(sessionStore.sex),
  })
  // Language from Intake, read-only with a "Change" link. The participant ID is
  // shown read-only in the participant field; the exported value stays the name.
  const lang = SCRIPTS[sessionStore.language] ? sessionStore.language : undefined
  const participantId =
    typeof sessionStore.participant_id === 'string' ? sessionStore.participant_id.trim() : ''
  setHostSession({ lang, lockLang: !!lang, participantId })
  await mountSpeech(mainRef.value, liveRef.value)
})

onUnmounted(() => {
  destroySpeech()
})
</script>

<style>
/* =========================================================================
 * Speech view — one-screen iPad layout.
 * The Speech module builds its screens in JS (routes/*.js); everything here is
 * CSS only, so every element, ID and handler is untouched. Selectors are
 * prefixed with .speech-shell so they win over the module's app.css/routes.css
 * (attached after this block). Results / Method keep their own layout and
 * scroll inside <main>.
 * ======================================================================= */

/* ---- Shell: fill the hub content area exactly (cancel its 2rem padding) ---- */
.speech-shell {
  display: flex;
  flex-direction: column;
  margin: -2rem;
  /* Visible viewport inside the hub (browser bars and safe areas excluded). */
  height: var(--smile-safe-h, 100vh);
  overflow: hidden;
}

/* Top bar: tighter, full width */
.speech-shell .topbar {
  flex: none;
  position: relative;
}
.speech-shell .topbar-in {
  max-width: none;
  padding: 8px 22px;
  gap: 14px;
}
.speech-shell .brand b {
  font-size: 20px;
}
.speech-shell nav.routes a {
  padding: 6px 12px;
  font-size: 13px;
}

/* Emergency strip: same message, one compact band */
.speech-shell .emergency {
  flex: none;
  position: relative;
  z-index: 39;
  background:
    repeating-linear-gradient(
      -45deg,
      rgb(var(--smile-red-rgb) / 0.05) 0 10px,
      transparent 10px 20px
    ),
    rgba(58, 0, 0, 0.85);
}
.speech-shell .emergency-in {
  max-width: none;
  align-items: center;
  padding: 6px 22px;
  font-size: 12.5px;
  line-height: 1.4;
}
.speech-shell .emergency-in .call {
  padding: 5px 12px;
  border: 1px solid var(--red);
  border-radius: 999px;
  background: rgb(var(--smile-red-rgb) / 0.18);
  font-size: 12px;
}

/* Routed area */
.speech-shell main#speech-main {
  flex: 1;
  min-height: 0;
  width: 100%;
  max-width: none;
  margin: 0;
  padding: 14px 22px 16px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}
.speech-shell main#speech-main > .page {
  flex: 0 0 auto;
}
.speech-shell main#speech-main > .page:has(> .session-grid),
.speech-shell main#speech-main > .page:has(> .record-split) {
  flex: 1 1 auto;
  min-height: 0;
  counter-reset: card;
}

/* ---- Shared: compact page head (title + lede on one line) ---- */
.speech-shell .page:has(> .session-grid) > .page-head,
.speech-shell .page:has(> .record-split) > .page-head {
  display: flex;
  align-items: baseline;
  gap: 16px;
  margin: 0 0 12px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--line);
  position: relative;
}
.speech-shell .page:has(> .session-grid) > .page-head::after,
.speech-shell .page:has(> .record-split) > .page-head::after {
  content: '';
  position: absolute;
  left: 0;
  bottom: -1px;
  width: 120px;
  height: 2px;
  background: var(--cyan);
  box-shadow: 0 0 10px var(--cyan);
}
.speech-shell .page:has(> .session-grid) > .page-head h1,
.speech-shell .page:has(> .record-split) > .page-head h1 {
  flex: none;
  font-size: 20px;
  letter-spacing: 0.08em;
  white-space: nowrap;
  color: #fff;
  text-shadow: 0 0 14px rgb(var(--smile-cyan-rgb) / 0.35);
}
.speech-shell .page:has(> .session-grid) > .page-head p,
.speech-shell .page:has(> .record-split) > .page-head p {
  margin: 0;
  max-width: none;
  font-size: 12.5px;
  line-height: 1.4;
}
.speech-shell .page:has(> .record-split) > .page-head p.dim {
  flex: none;
  margin-left: auto;
  white-space: nowrap;
}

/* ---- Shared: card style matching Intake / Face (cut corner, numbered title) ---- */
.speech-shell .page:has(> .session-grid) .panel,
.speech-shell .page:has(> .record-split) .panel {
  min-width: 0;
  min-height: 0;
  padding: 14px 18px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background:
    linear-gradient(180deg, rgb(var(--smile-cyan-rgb) / 0.05), transparent 40%), var(--panel);
  box-shadow: none;
  clip-path: polygon(0 0, calc(100% - 16px) 0, 100% 16px, 100% 100%, 0 100%);
}
.speech-shell .page:has(> .session-grid) .panel::before,
.speech-shell .page:has(> .record-split) .panel::before {
  top: 0;
  left: calc(100% - 16px);
  width: 22.6px;
  height: 1px;
  border: 0;
  border-radius: 0;
  opacity: 1;
  background: var(--cyan);
  box-shadow: 0 0 6px var(--cyan);
  transform-origin: top left;
  transform: rotate(45deg);
}
.speech-shell .page:has(> .session-grid) .panel::after,
.speech-shell .page:has(> .record-split) .panel::after {
  display: none;
}
.speech-shell .page:has(> .session-grid) .ptitle,
.speech-shell .page:has(> .record-split) .ptitle {
  justify-content: flex-start;
  margin-bottom: 10px;
  font-size: 12px;
  letter-spacing: 0.14em;
  color: var(--text);
  text-shadow: none;
}
.speech-shell .page:has(> .session-grid) .ptitle::before,
.speech-shell .page:has(> .record-split) .ptitle::before {
  counter-increment: card;
  content: counter(card, decimal-leading-zero);
  color: var(--orange);
  text-shadow: 0 0 8px rgb(var(--smile-orange-rgb) / 0.5);
}
.speech-shell .page:has(> .session-grid) .ptitle .meta,
.speech-shell .page:has(> .record-split) .ptitle .meta {
  margin-left: auto;
  font-family: var(--sans);
  font-size: 11.5px;
  font-weight: 400;
  letter-spacing: 0.02em;
}
.speech-shell .page:has(> .session-grid) .warn-box,
.speech-shell .page:has(> .record-split) .warn-box {
  margin: 0;
  padding: 8px 12px;
  font-size: 12.5px;
  line-height: 1.4;
}

/* Primary buttons get the Intake/Face cut corners */
.speech-shell .page:has(> .session-grid) button.go,
.speech-shell .page:has(> .record-split) button.go,
.speech-shell .page:has(> .record-split) button.stop {
  min-height: 46px;
  border-radius: 4px;
  clip-path: polygon(
    0 0,
    calc(100% - 10px) 0,
    100% 10px,
    100% 100%,
    10px 100%,
    0 calc(100% - 10px)
  );
}
.speech-shell .page:has(> .session-grid) button,
.speech-shell .page:has(> .record-split) button {
  min-height: 44px;
}

/* =========================== SESSION =========================== */
.speech-shell .page:has(> .session-grid) {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  grid-template-rows: auto auto auto minmax(0, 1fr);
  grid-template-areas:
    'head  head'
    'setup mic'
    'setup warn'
    'setup start';
  gap: 0 16px;
  align-content: start;
}
.speech-shell .page:has(> .session-grid) > .page-head {
  grid-area: head;
}
.speech-shell .page > .session-grid {
  display: contents;
}
.speech-shell .session-grid > .panel:first-child {
  grid-area: setup;
  display: flex;
  flex-direction: column;
}
.speech-shell .session-grid > .panel:last-child {
  grid-area: mic;
}
.speech-shell .page > #unvalidatedWarn {
  grid-area: warn;
}
.speech-shell .page > #unvalidatedWarn:not(:empty) {
  margin-top: 12px;
}
.speech-shell .page > .start-row {
  grid-area: start;
  align-self: end;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  margin: 14px 0 0;
}
.speech-shell .start-row #startBtn {
  width: 100%;
  min-height: 60px;
  font-size: 16px;
  letter-spacing: 0.12em;
}
.speech-shell .start-row > .dim {
  font-size: 12px;
  text-align: center;
}

/* Values set in Intake: read-only, with a small "Change" link under the field */
.speech-shell [data-host-locked] {
  opacity: 1;
  color: var(--cyan);
  background: rgb(var(--smile-cyan-rgb) / 0.04);
  border-style: dashed;
  cursor: default;
}
.speech-shell .session-grid button.host-change {
  align-self: flex-start;
  min-height: 0;
  margin-top: 2px;
  padding: 2px 0;
  border: 0;
  background: none;
  box-shadow: none;
  color: var(--cyan);
  font-size: 11.5px;
  letter-spacing: 0.04em;
  text-decoration: underline;
  text-transform: none;
  cursor: pointer;
}

/* Participant fields: code / age / sex / timepoint on one row, language below */
.speech-shell .session-grid .setup-fields {
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 0.7fr) minmax(0, 1fr) minmax(0, 1fr);
  gap: 10px 12px;
}
.speech-shell .session-grid .field > label {
  margin-bottom: 4px;
  font-size: 10px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.speech-shell .session-grid input,
.speech-shell .session-grid select {
  min-height: 44px;
  font-size: 15px;
  border-bottom: 2px solid rgb(var(--smile-cyan-rgb) / 0.35);
}

/* Language consequences: 2-column tiles instead of a tall list */
.speech-shell .session-grid .panel:first-child > .field.full {
  margin-top: 12px !important;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.speech-shell .session-grid .consequences {
  flex: 1;
  grid-template-columns: 1fr 1fr;
  grid-auto-rows: minmax(min-content, 1fr);
  gap: 6px;
  margin-top: 2px;
}
.speech-shell .session-grid .consequence {
  flex-direction: column;
  justify-content: center;
  gap: 2px;
  padding: 6px 10px;
  font-size: 12.5px;
  line-height: 1.3;
  border-color: var(--line);
  border-radius: 6px;
}
.speech-shell .session-grid .consequence:last-child {
  grid-column: 1 / -1;
}
.speech-shell .session-grid .consequence .val {
  flex: none;
}
.speech-shell .session-grid .consequence .lab {
  min-width: 0;
  padding: 0;
  font-family: var(--display);
  font-size: 9.5px;
  letter-spacing: 0.12em;
}

/* Microphone & context */
.speech-shell .session-grid .rows {
  gap: 5px;
}
.speech-shell .session-grid .rw {
  font-size: 13px;
  padding: 3px 0;
  border-bottom: 1px solid var(--line2);
}
.speech-shell .session-grid .rw .v {
  font-size: 12px;
}
.speech-shell .session-grid .panel:last-child > .field {
  margin-top: 10px !important;
}
.speech-shell .session-grid .panel:last-child .rec-controls {
  margin-top: 10px;
}
.speech-shell #enableMic {
  width: 100%;
  min-height: 50px;
}
.speech-shell #enableMic:disabled {
  opacity: 1;
  color: var(--green);
  background: rgb(var(--smile-green-rgb) / 0.08);
  border-color: rgb(var(--smile-green-rgb) / 0.5);
  box-shadow: none;
}
.speech-shell .session-grid .level-check {
  margin-top: 10px;
}
.speech-shell .session-grid .level-check label {
  font-size: 10px;
}
.speech-shell .session-grid .meter {
  height: 10px;
  margin-top: 4px;
}
.speech-shell .session-grid .level-verdict {
  margin-top: 6px;
  font-size: 13px;
}

/* ============================ RECORD ============================ */
/* All record panels + footer re-flow onto one page grid:
   signal / transcript / quality / footer on the left, the task card full-height
   on the right (the script stays the largest thing on screen). */
.speech-shell .page:has(> .record-split) {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.2fr);
  grid-template-rows: auto auto minmax(120px, 1.15fr) minmax(80px, 1fr) auto auto;
  grid-template-areas:
    'head   head'
    'warn   warn'
    'signal task'
    'tx     task'
    'qual   task'
    'foot   task';
  column-gap: 16px;
  row-gap: 0;
}
.speech-shell .page:has(> .record-split) > .page-head {
  grid-area: head;
}
.speech-shell .page:has(> .record-split) > #recWarn {
  grid-area: warn;
}
.speech-shell .page:has(> .record-split) > #recWarn:not(:empty) {
  margin-bottom: 10px;
}
.speech-shell .page > .record-split,
.speech-shell .record-split > .signal-col,
.speech-shell .record-split > .control-col {
  display: contents;
}
.speech-shell .record-split .live-wrap,
.speech-shell .record-split .transcript-panel,
.speech-shell .record-split .quality-panel {
  margin-bottom: 12px;
}
.speech-shell .record-split .live-wrap {
  grid-area: signal;
  display: flex;
  flex-direction: column;
}
.speech-shell .record-split .live-wrap canvas.cv-live {
  flex: 1 1 0;
  min-height: 0;
  height: auto;
  border: 1px solid var(--line2);
}
.speech-shell .record-split .live-wrap > div {
  margin-top: 6px !important;
  font-size: 12.5px;
}
.speech-shell .record-split .live-wrap .meter {
  flex: none;
  height: 10px;
  margin-top: 4px;
}
.speech-shell .record-split .transcript-panel {
  grid-area: tx;
  display: flex;
  flex-direction: column;
}
.speech-shell .record-split .transcript-panel .tx {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 12px;
  font-size: 14.5px;
}
.speech-shell .record-split .quality-panel {
  grid-area: qual;
  max-height: 190px;
  overflow-y: auto;
}
.speech-shell .record-split .quality-panel .rows {
  gap: 2px;
}
.speech-shell .record-split .quality-panel .rw {
  font-size: 12.5px;
  padding: 2px 0;
  border-bottom: 1px solid var(--line2);
}

/* Task panel: stepper, big script, controls; extras at the bottom */
.speech-shell .record-split .control-col > .panel:first-child {
  grid-area: task;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}
.speech-shell .record-split .stepper {
  flex: none;
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  gap: 8px;
  margin-bottom: 10px;
}
.speech-shell .record-split .step-chip {
  justify-content: center;
  min-height: 44px;
  padding: 6px 12px;
  font-size: 13px;
  border-color: var(--line);
  border-radius: 8px;
  background: var(--panel2);
  cursor: pointer;
}
.speech-shell .record-split .step-chip[data-state='active'] {
  background: rgb(var(--smile-cyan-rgb) / 0.1);
}
.speech-shell .record-split .step-chip[data-state='done'] {
  background: rgb(var(--smile-green-rgb) / 0.06);
}
.speech-shell .record-split .script-big {
  flex: 1 0 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 16px 20px;
  border: 1px solid var(--line);
  border-left: 3px solid var(--cyan);
  border-radius: 8px;
  background: rgb(var(--smile-cyan-rgb) / 0.04);
}
.speech-shell .record-split .script-big .line {
  font-size: clamp(20px, 3vh, 32px);
  line-height: 1.35;
  color: #fff;
}
.speech-shell .record-split .script-big .roman {
  font-size: 15px;
  margin-top: 6px;
}
.speech-shell .record-split .script-big details {
  margin-top: 8px;
  padding-top: 6px;
}
.speech-shell .record-split .script-big > .dim:first-child {
  margin-bottom: 4px !important;
}
.speech-shell .record-split .rec-controls {
  flex: none;
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr) auto;
  margin-top: 10px;
  gap: 8px;
}
.speech-shell .record-split .rec-controls > button {
  min-width: 0;
  padding: 0 12px;
  font-size: 12.5px;
  letter-spacing: 0.05em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
/* Record / Stop: the big primary, spanning two columns; timer beside it */
.speech-shell .record-split .rec-controls > button:first-child {
  grid-column: 1 / 3;
  min-height: 52px;
  font-size: 15px;
  letter-spacing: 0.1em;
}
.speech-shell .record-split .rec-timer {
  grid-column: 3;
  grid-row: 1;
  align-self: center;
  text-align: center;
  padding: 6px 12px;
  font-size: 15px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--bg2);
}
.speech-shell .record-split .thumb-row {
  flex: none;
  margin-top: 10px;
}
.speech-shell .record-split .thumb-row:empty {
  display: none;
}
.speech-shell .record-split .thumb-row canvas {
  height: 44px;
}
.speech-shell .record-split .control-col > .panel:first-child > label {
  flex: none;
  margin-top: 8px !important;
  font-size: 12px !important;
  line-height: 1.3;
}
.speech-shell .record-split .control-col > .panel:first-child > label input {
  width: 18px !important;
  height: 18px;
  flex: none;
  accent-color: var(--cyan);
}
.speech-shell .record-split #modelNote {
  flex: none;
  margin: 8px 0 0 !important;
  padding-top: 6px;
  border-top: 1px solid var(--line2);
  font-size: 11px !important;
  line-height: 1.35;
}

/* Recorded count (top right of the page head) */
.speech-shell .page-head .prog-text {
  font-family: var(--display);
  font-size: 12px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--cyan);
}

/* Footer: Repeat test + Next test */
.speech-shell .page:has(> .record-split) > .record-footer {
  grid-area: foot;
  position: static;
  margin: 0;
  padding: 8px 8px 8px 14px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--panel);
}
.speech-shell .record-footer {
  gap: 10px;
}
.speech-shell .record-footer button {
  min-width: 190px;
  min-height: 48px;
}

/* ---- Short landscape screens (iPad mini / Safari toolbar) ---- */
@media (max-height: 760px) {
  .speech-shell .topbar-in {
    padding: 6px 20px;
  }
  .speech-shell .emergency-in {
    padding: 5px 20px;
    font-size: 12px;
  }
  .speech-shell main#speech-main {
    padding: 10px 20px 12px;
  }
  .speech-shell .page:has(> .session-grid) > .page-head,
  .speech-shell .page:has(> .record-split) > .page-head {
    margin-bottom: 10px;
    padding-bottom: 8px;
  }
  .speech-shell .page:has(> .session-grid) .panel,
  .speech-shell .page:has(> .record-split) .panel {
    padding: 12px 16px;
  }
  .speech-shell .session-grid .consequence {
    padding: 5px 9px;
    font-size: 12px;
  }
  .speech-shell .record-split .live-wrap,
  .speech-shell .record-split .transcript-panel,
  .speech-shell .record-split .quality-panel {
    margin-bottom: 10px;
  }
  .speech-shell .record-split .quality-panel {
    max-height: 150px;
  }
  .speech-shell .record-split #modelNote {
    font-size: 10.5px !important;
  }
  .speech-shell .record-split .stepper {
    margin-bottom: 8px;
  }
  .speech-shell .record-split .step-chip {
    min-height: 40px;
  }
}
</style>
