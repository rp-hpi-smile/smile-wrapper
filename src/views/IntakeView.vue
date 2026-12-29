<script setup>
import { reactive, ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useSessionStore } from '../stores/session.js'
import { md5 } from '../utils/md5.js'
import { formatParticipantId } from '../utils/participant.js'
import { SESSION_LANGUAGES, DEFAULT_LANGUAGE } from '../utils/session.js'
import { useKeepFocusedVisible } from '../composables/useKeepFocusedVisible.js'

// Session_ID seed is a timestamp plus randomness only; never participant-identifying data.
function generateSessionId() {
  return md5(Date.now() + ':' + Math.random().toString(36).slice(2))
}

// Generated once per load; plain const so it never changes while the view is mounted.
const sessionId = generateSessionId()
const sessionShort = sessionId.slice(0, 8).toUpperCase()

const router = useRouter()
const sessionStore = useSessionStore()

const form = reactive({
  full_name: '',
  age: '',
  sex: '',
})

// Language is pre-selected, so it never blocks Save (kept out of `form`).
const language = ref(DEFAULT_LANGUAGE)

const participantId = computed(() => formatParticipantId(form.full_name))

const initials = computed(() => {
  const parts = form.full_name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return ''
  const first = parts[0][0]
  const last = parts.length > 1 ? parts[parts.length - 1][0] : ''
  return (first + last).toUpperCase()
})

const SEX_OPTIONS = ['Male', 'Female', 'Other', 'Prefer not to say']

const SAFETY_ITEMS = [
  { id: 'safe-sit-stand', label: 'I can safely sit or stand for the duration of the test' },
  { id: 'clear-space', label: 'I have clear space around me' },
  { id: 'device-stable', label: 'My device is securely placed on a stable surface' },
  { id: 'no-arm-pain', label: 'I am not experiencing pain when raising my arms' },
  {
    id: 'stop-if-unwell',
    label: 'I understand to stop if feeling unwell, dizzy, unstable, or uncomfortable',
  },
]

const STOP_SIGNS = [
  'Sudden weakness or numbness on one side',
  'Difficulty speaking or understanding speech',
  'Sudden severe headache',
  'Sudden vision problems',
  'Loss of balance or coordination',
]

// Safety confirmations (not persisted with the intake data)
const confirmed = reactive(Object.fromEntries(SAFETY_ITEMS.map((i) => [i.id, false])))
const confirmedCount = computed(() => SAFETY_ITEMS.filter((i) => confirmed[i.id]).length)
const allConfirmed = computed(() => confirmedCount.value === SAFETY_ITEMS.length)

const filled = (v) => String(v).trim() !== ''
const identityDone = computed(() => Object.values(form).every(filled))

// All fields must be non-empty strings and all safety items confirmed
const isFormComplete = computed(() => identityDone.value && allConfirmed.value)

// What is still blocking Save, shown beside the button
const missing = computed(() => {
  const m = []
  if (!filled(form.full_name)) m.push('name')
  if (!filled(form.age)) m.push('age')
  if (!filled(form.sex)) m.push('sex')
  const left = SAFETY_ITEMS.length - confirmedCount.value
  if (left) m.push(`${left} safety check${left > 1 ? 's' : ''}`)
  return m
})

// On iPad the form scrolls inside .intake-layout; keep the focused field above
// the on-screen keyboard by scrolling that container, never the page.
const layoutEl = ref(null)
const ageEl = ref(null)
useKeepFocusedVisible(layoutEl)

// Age is a text field (so pattern/inputmode give the iPad numeric keypad);
// keep digits only and store a number, as the number input did.
function onAgeInput(e) {
  const digits = e.target.value.replace(/\D/g, '').slice(0, 3)
  if (e.target.value !== digits) e.target.value = digits
  form.age = digits === '' ? '' : Number(digits)
}

// Keyboard "Next" moves from Full name to Age; "Done" on Age closes the
// keyboard. Neither submits the form.
function focusAge() {
  ageEl.value?.focus({ preventScroll: true })
}
function closeKeyboard(e) {
  e.target.blur()
}

function handleSave() {
  if (!isFormComplete.value) return
  sessionStore.setIntake({
    participant_id: participantId.value,
    session_id: sessionId,
    full_name: form.full_name,
    age: form.age,
    sex: form.sex,
    language: language.value,
  })
  router.push({ name: 'hub' })
}
</script>

<template>
  <main ref="layoutEl" class="intake-layout">
    <!-- Top bar -->
    <header class="topbar">
      <div class="brand">
        <span class="brand-mark">SMILE</span>
        <span class="brand-sub">Session Intake</span>
      </div>

      <ol class="steps" aria-label="Progress">
        <li :class="{ done: identityDone }"><span>01</span> Participant</li>
        <li :class="{ done: allConfirmed }"><span>02</span> Safety</li>
        <li :class="{ done: isFormComplete }"><span>03</span> Launch</li>
      </ol>

      <div class="session-chip" :title="'Session ID: ' + sessionId">
        <span class="chip-label">Session</span>
        <span class="chip-value">{{ sessionShort }}</span>
        <span class="chip-dot" aria-hidden="true"></span>
      </div>
    </header>

    <form class="console" @submit.prevent="handleSave" novalidate>
      <!-- 01 Participant -->
      <fieldset class="panel panel-identity" :class="{ complete: identityDone }">
        <legend class="panel-title"><span class="panel-num">01</span> Participant</legend>

        <div class="id-card">
          <div class="avatar" aria-label="Photo placeholder">
            <span v-if="initials" class="avatar-initials">{{ initials }}</span>
            <svg v-else viewBox="0 0 24 24" class="avatar-icon" aria-hidden="true">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" />
            </svg>
          </div>
          <div class="id-readout">
            <span class="readout-label">Participant ID</span>
            <span class="readout-value" :class="{ empty: participantId === '—' }">
              {{ participantId === '—' ? 'Awaiting name…' : participantId }}
            </span>
          </div>
        </div>

        <div class="field">
          <label for="full_name">Full name</label>
          <input
            id="full_name"
            v-model="form.full_name"
            type="text"
            autocomplete="name"
            enterkeyhint="next"
            placeholder="e.g. Tan Mei Ling"
            @keydown.enter.prevent="focusAge"
          />
        </div>

        <div class="field">
          <label for="age">Age</label>
          <div class="input-unit">
            <input
              id="age"
              ref="ageEl"
              :value="form.age"
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              maxlength="3"
              enterkeyhint="done"
              autocomplete="off"
              placeholder="—"
              @input="onAgeInput"
              @keydown.enter.prevent="closeKeyboard"
            />
            <span class="unit">years</span>
          </div>
        </div>

        <fieldset class="field" id="sex">
          <legend class="field-legend">Sex</legend>
          <div class="segmented" role="radiogroup">
            <label
              v-for="opt in SEX_OPTIONS"
              :key="opt"
              class="seg"
              :class="{ on: form.sex === opt }"
            >
              <input v-model="form.sex" type="radio" name="sex" :value="opt" />
              <span>{{ opt }}</span>
            </label>
          </div>
        </fieldset>

        <fieldset class="field" id="session-language">
          <legend class="field-legend">Language (all modules)</legend>
          <div class="segmented" role="radiogroup">
            <label
              v-for="opt in SESSION_LANGUAGES"
              :key="opt.code"
              class="seg"
              :class="{ on: language === opt.code }"
            >
              <input v-model="language" type="radio" name="session-language" :value="opt.code" />
              <span>{{ opt.label }}</span>
            </label>
          </div>
        </fieldset>
      </fieldset>

      <!-- 02 Safety -->
      <fieldset class="panel panel-safety" :class="{ complete: allConfirmed }">
        <legend class="panel-title">
          <span class="panel-num">02</span> Safety Checklist
          <span class="counter" aria-live="polite"
            >{{ confirmedCount }}/{{ SAFETY_ITEMS.length }}</span
          >
        </legend>

        <div class="meter" aria-hidden="true">
          <span :style="{ width: (confirmedCount / SAFETY_ITEMS.length) * 100 + '%' }"></span>
        </div>

        <div class="checklist">
          <label
            v-for="item in SAFETY_ITEMS"
            :key="item.id"
            class="check-tile"
            :class="{ on: confirmed[item.id] }"
          >
            <input v-model="confirmed[item.id]" type="checkbox" />
            <span class="tick" aria-hidden="true">
              <svg viewBox="0 0 16 16"><path d="M3 8.5l3.2 3L13 4.5" /></svg>
            </span>
            <span class="check-text">{{ item.label }}</span>
          </label>
        </div>

        <p class="note">
          <span class="note-icon" aria-hidden="true">i</span>
          We recommend performing this test while seated if you are uncertain about your balance.
        </p>
      </fieldset>

      <!-- Stop conditions -->
      <section class="stop-strip" role="alert" aria-live="assertive">
        <div class="stop-head">
          <span class="stop-icon" aria-hidden="true">!</span>
          <strong>STOP immediately and seek emergency medical attention if you experience:</strong>
        </div>
        <ul class="stop-list">
          <li v-for="s in STOP_SIGNS" :key="s">{{ s }}</li>
        </ul>
      </section>

      <!-- Launch bar -->
      <footer class="launch-bar">
        <p class="launch-status" :class="{ ready: isFormComplete }" aria-live="polite">
          <template v-if="isFormComplete">All systems go. Ready to begin.</template>
          <template v-else>Still needed: {{ missing.join(' · ') }}</template>
        </p>
        <button type="submit" class="btn-save" :disabled="!isFormComplete">
          Save &amp; Continue <span aria-hidden="true">→</span>
        </button>
      </footer>
    </form>
  </main>
</template>

<style scoped>
/* ── TRON / BlazePod theme ── */
.intake-layout {
  --bg: var(--smile-bg);
  --panel: #0b1324;
  --field: #0f1a30;
  --cyan: var(--smile-cyan);
  --cyan-dim: rgb(var(--smile-cyan-rgb) / 0.18);
  --cyan-glow: rgb(var(--smile-cyan-rgb) / 0.35);
  --orange: var(--smile-orange);
  --red: #ff2d4a;
  --text: var(--smile-text);
  --muted: var(--smile-muted);

  min-height: 100vh;
  display: flex;
  flex-direction: column;
  padding: 1.25rem 2rem 0;
  box-sizing: border-box;
  background-color: var(--bg);
  color: var(--text);
  font-family: var(--smile-body);
  -webkit-tap-highlight-color: transparent;
  touch-action: manipulation;
  background-image:
    radial-gradient(ellipse at 50% -10%, rgb(var(--smile-cyan-rgb) / 0.12), transparent 60%),
    linear-gradient(rgb(var(--smile-cyan-rgb) / 0.06) 1px, transparent 1px),
    linear-gradient(90deg, rgb(var(--smile-cyan-rgb) / 0.06) 1px, transparent 1px);
  background-size:
    100% 100%,
    40px 40px,
    40px 40px;
}

/* ── Top bar ── */
.topbar {
  width: 100%;
  max-width: 1180px;
  margin: 0 auto 1.5rem;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 1rem;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--cyan-dim);
  position: relative;
}
.topbar::after {
  content: '';
  position: absolute;
  left: 0;
  bottom: -1px;
  width: 140px;
  height: 2px;
  background: var(--cyan);
  box-shadow: 0 0 10px var(--cyan);
}

.brand {
  display: flex;
  align-items: baseline;
  gap: 0.75rem;
}
.brand-mark {
  font-family: var(--smile-display);
  font-weight: 900;
  font-size: 1.35rem;
  letter-spacing: 0.18em;
  color: var(--cyan);
  text-shadow: 0 0 14px var(--cyan-glow);
}
.brand-sub {
  font-family: var(--smile-display);
  font-size: 0.65rem;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--muted);
}

.steps {
  display: flex;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.steps li {
  font-family: var(--smile-display);
  font-size: 0.62rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--muted);
  padding: 0.45rem 0.8rem;
  border: 1px solid var(--cyan-dim);
  border-radius: 999px;
  transition: all 0.25s;
}
.steps li span {
  color: var(--cyan);
  margin-right: 0.3rem;
}
.steps li.done {
  color: var(--bg);
  background: var(--cyan);
  border-color: var(--cyan);
  box-shadow: 0 0 12px var(--cyan-glow);
}
.steps li.done span {
  color: var(--bg);
}

.session-chip {
  justify-self: end;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.4rem 0.8rem;
  border: 1px solid var(--cyan-dim);
  border-radius: 4px;
  background: rgb(var(--smile-cyan-rgb) / 0.04);
}
.chip-label {
  font-family: var(--smile-display);
  font-size: 0.58rem;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--muted);
}
.chip-value {
  font-family: ui-monospace, 'SFMono-Regular', Consolas, monospace;
  font-size: 0.85rem;
  letter-spacing: 0.08em;
  color: var(--cyan);
}
.chip-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #22e58a;
  box-shadow: 0 0 8px #22e58a;
  animation: pulse 2s ease-in-out infinite;
}
@keyframes pulse {
  50% {
    opacity: 0.35;
  }
}

/* ── Console grid ── */
.console {
  flex: 1;
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
  grid-template-areas:
    'p s'
    'stop stop'
    'bar bar';
  gap: 1.25rem 1.5rem;
  align-content: start;
}

/* Panels */
.panel {
  margin: 0;
  min-width: 0;
  padding: 1.25rem 1.5rem 1.5rem;
  background:
    linear-gradient(180deg, rgb(var(--smile-cyan-rgb) / 0.05), transparent 40%), var(--panel);
  border: 1px solid var(--cyan-dim);
  border-radius: 8px;
  position: relative;
  transition:
    border-color 0.3s,
    box-shadow 0.3s;
  /* clipped TRON corner */
  clip-path: polygon(0 0, calc(100% - 18px) 0, 100% 18px, 100% 100%, 0 100%);
}
.panel::after {
  content: '';
  position: absolute;
  top: 0;
  left: calc(100% - 18px);
  width: 25.5px;
  height: 1px;
  background: var(--cyan);
  box-shadow: 0 0 6px var(--cyan);
  transform-origin: top left;
  transform: rotate(45deg);
}
.panel-identity {
  grid-area: p;
}
.panel-safety {
  grid-area: s;
}
.panel.complete {
  border-color: rgb(var(--smile-cyan-rgb) / 0.55);
  box-shadow: inset 0 0 30px rgb(var(--smile-cyan-rgb) / 0.08);
}

.panel-title {
  float: left; /* pulls legend inside the box */
  width: 100%;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0;
  margin-bottom: 1.1rem;
  font-family: var(--smile-display);
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--text);
}
.panel-title + * {
  clear: both;
}
.panel-num {
  color: var(--orange);
  text-shadow: 0 0 8px rgb(var(--smile-orange-rgb) / 0.5);
}
.counter {
  margin-left: auto;
  font-size: 0.75rem;
  color: var(--cyan);
}

/* ID card */
.id-card {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.85rem;
  margin-bottom: 1.25rem;
  border: 1px dashed var(--cyan-dim);
  border-radius: 6px;
  background: rgb(var(--smile-cyan-rgb) / 0.03);
}
.avatar {
  flex-shrink: 0;
  width: 64px;
  height: 64px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  border: 2px solid var(--cyan);
  box-shadow:
    0 0 12px var(--cyan-glow),
    inset 0 0 12px rgb(var(--smile-cyan-rgb) / 0.15);
  background: var(--field);
}
.avatar-initials {
  font-family: var(--smile-display);
  font-weight: 700;
  font-size: 1.2rem;
  color: var(--cyan);
}
.avatar-icon {
  width: 30px;
  height: 30px;
  fill: none;
  stroke: var(--muted);
  stroke-width: 1.6;
}
.id-readout {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 0;
}
.readout-label {
  font-family: var(--smile-display);
  font-size: 0.58rem;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--muted);
}
.readout-value {
  font-weight: 600;
  font-size: 1.05rem;
  color: var(--cyan);
  text-shadow: 0 0 8px var(--cyan-glow);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.readout-value.empty {
  color: var(--muted);
  text-shadow: none;
  font-style: italic;
  font-weight: 400;
}

/* Fields */
.field {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  margin: 0 0 1.1rem;
  padding: 0;
  border: 0;
  min-width: 0;
}
.field:last-child {
  margin-bottom: 0;
}
.field > label,
.field-legend {
  padding: 0;
  margin-bottom: 0.4rem;
  font-family: var(--smile-display);
  font-size: 0.62rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--muted);
}
.field input[type='text'],
.field input[type='number'] {
  width: 100%;
  box-sizing: border-box;
  padding: 0.75rem 0.9rem;
  font-family: var(--smile-body);
  font-size: 1.05rem;
  color: var(--text);
  background: var(--field);
  border: 1px solid var(--cyan-dim);
  border-bottom: 2px solid rgb(var(--smile-cyan-rgb) / 0.35);
  border-radius: 4px;
  outline: none;
  transition:
    border-color 0.15s,
    box-shadow 0.15s;
}
.field input::placeholder {
  color: #4a5675;
}
.field input:focus {
  border-color: var(--cyan);
  box-shadow: 0 0 0 3px rgb(var(--smile-cyan-rgb) / 0.15);
}
.input-unit {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
.input-unit input {
  max-width: 140px;
}
.unit {
  font-family: var(--smile-display);
  font-size: 0.62rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--muted);
}
/* hide number spinners */
.field input[type='number']::-webkit-inner-spin-button,
.field input[type='number']::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
.field input[type='number'] {
  -moz-appearance: textfield;
  appearance: textfield;
}

/* Segmented sex selector */
.segmented {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.4rem;
}
.seg {
  position: relative;
  cursor: pointer;
}
.seg input {
  position: absolute;
  opacity: 0;
  inset: 0;
  margin: 0;
  cursor: pointer;
}
.seg span {
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  min-height: 46px;
  padding: 0.35rem 0.4rem;
  font-size: 0.85rem;
  line-height: 1.15;
  color: var(--muted);
  background: var(--field);
  border: 1px solid var(--cyan-dim);
  border-radius: 4px;
  transition: all 0.15s;
}
.seg:hover span {
  color: var(--text);
  border-color: rgb(var(--smile-cyan-rgb) / 0.4);
}
.seg.on span {
  color: var(--bg);
  font-weight: 700;
  background: var(--cyan);
  border-color: var(--cyan);
  box-shadow: 0 0 14px var(--cyan-glow);
}
.seg input:focus-visible + span {
  outline: 2px solid var(--orange);
  outline-offset: 2px;
}

/* Safety meter */
.meter {
  height: 4px;
  margin-bottom: 1rem;
  background: rgb(var(--smile-cyan-rgb) / 0.1);
  border-radius: 2px;
  overflow: hidden;
}
.meter span {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, var(--orange), var(--cyan));
  box-shadow: 0 0 10px var(--cyan);
  transition: width 0.3s ease;
}

/* Checklist tiles */
.checklist {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.check-tile {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.85rem;
  padding: 0.8rem 1rem;
  min-height: 52px;
  box-sizing: border-box;
  background: var(--field);
  border: 1px solid var(--cyan-dim);
  border-left: 3px solid var(--cyan-dim);
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.18s;
}
.check-tile:hover {
  border-color: rgb(var(--smile-cyan-rgb) / 0.4);
}
.check-tile input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}
.tick {
  flex-shrink: 0;
  width: 22px;
  height: 22px;
  display: grid;
  place-items: center;
  border: 1.5px solid rgb(var(--smile-cyan-rgb) / 0.45);
  border-radius: 4px;
  transition: all 0.18s;
}
.tick svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: var(--bg);
  stroke-width: 2.4;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0;
}
.check-text {
  line-height: 1.35;
  font-size: 0.98rem;
}
.check-tile.on {
  border-color: rgb(var(--smile-cyan-rgb) / 0.5);
  border-left-color: var(--cyan);
  background: rgb(var(--smile-cyan-rgb) / 0.08);
}
.check-tile.on .tick {
  background: var(--cyan);
  border-color: var(--cyan);
  box-shadow: 0 0 10px var(--cyan-glow);
}
.check-tile.on .tick svg {
  opacity: 1;
}
.check-tile input:focus-visible ~ .tick {
  outline: 2px solid var(--orange);
  outline-offset: 2px;
}

.note {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  margin: 1rem 0 0;
  font-size: 0.88rem;
  color: var(--muted);
}
.note-icon {
  flex-shrink: 0;
  width: 18px;
  height: 18px;
  display: grid;
  place-items: center;
  font-family: var(--smile-display);
  font-size: 0.65rem;
  font-weight: 700;
  color: var(--cyan);
  border: 1px solid var(--cyan);
  border-radius: 50%;
}

/* Stop conditions strip */
.stop-strip {
  grid-area: stop;
  padding: 0.9rem 1.25rem;
  background:
    repeating-linear-gradient(-45deg, rgba(255, 45, 74, 0.06) 0 10px, transparent 10px 20px),
    rgba(255, 45, 74, 0.08);
  border: 1px solid rgba(255, 45, 74, 0.55);
  border-left: 4px solid var(--red);
  border-radius: 6px;
}
.stop-head {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin-bottom: 0.6rem;
  color: #ff6b80;
  font-size: 0.95rem;
}
.stop-icon {
  flex-shrink: 0;
  width: 22px;
  height: 22px;
  display: grid;
  place-items: center;
  font-family: var(--smile-display);
  font-weight: 900;
  font-size: 0.8rem;
  color: #fff;
  background: var(--red);
  border-radius: 50%;
  box-shadow: 0 0 10px rgba(255, 45, 74, 0.6);
}
.stop-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.stop-list li {
  padding: 0.3rem 0.7rem;
  font-size: 0.85rem;
  color: #ffd9de;
  background: rgba(255, 45, 74, 0.12);
  border: 1px solid rgba(255, 45, 74, 0.35);
  border-radius: 999px;
}

/* Launch bar (sticky) */
.launch-bar {
  grid-area: bar;
  position: sticky;
  bottom: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 1.25rem;
  margin: 0 -2rem;
  padding: 1rem 2rem 1.25rem;
  background: linear-gradient(180deg, transparent, var(--bg) 35%);
}
.launch-status {
  margin: 0;
  font-size: 0.88rem;
  color: var(--muted);
}
.launch-status.ready {
  color: #22e58a;
  text-shadow: 0 0 8px rgba(34, 229, 138, 0.4);
}

.btn-save {
  padding: 0.9rem 2.25rem;
  font-family: var(--smile-display);
  font-size: 0.85rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: #fff;
  background: var(--orange);
  border: none;
  border-radius: 4px;
  cursor: pointer;
  clip-path: polygon(
    0 0,
    calc(100% - 12px) 0,
    100% 12px,
    100% 100%,
    12px 100%,
    0 calc(100% - 12px)
  );
  transition:
    filter 0.2s,
    opacity 0.15s;
  filter: drop-shadow(0 0 10px rgb(var(--smile-orange-rgb) / 0.6));
}
.btn-save:hover:not(:disabled) {
  filter: drop-shadow(0 0 18px rgb(var(--smile-orange-rgb) / 0.9));
}
.btn-save:focus-visible {
  outline: 2px solid var(--cyan);
  outline-offset: 3px;
}
.btn-save:disabled {
  color: var(--muted);
  background: #1a2238;
  filter: none;
  cursor: not-allowed;
}

/* ── iPad landscape: fit everything on one screen, no scrolling ── */
@media (orientation: landscape) and (min-width: 1000px) and (max-height: 1080px) {
  .intake-layout {
    height: 100vh;
    height: 100dvh;
    min-height: 0;
    padding: max(0.75rem, env(safe-area-inset-top)) max(1.5rem, env(safe-area-inset-right)) 0
      max(1.5rem, env(safe-area-inset-left));
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  /* While the on-screen keyboard is open, useKeepFocusedVisible sets
     --kb-inset (keyboard height). A spacer of that height after the form
     gives the container room to scroll the focused field above the keyboard
     without squeezing the form (which would push its top off-screen). */
  .intake-layout::after {
    content: '';
    flex: none;
    height: var(--kb-inset, 0px);
  }
  .topbar {
    margin-bottom: 0.9rem;
    padding-bottom: 0.7rem;
  }
  .console {
    flex: 1 0 auto;
    min-height: 0;
    grid-template-rows: auto auto auto;
    align-content: center;
    gap: clamp(0.7rem, 1.6vh, 1.25rem) 1.25rem;
  }
  .panel {
    padding: 1rem 1.25rem;
    display: flex;
    flex-direction: column;
  }
  .panel-title {
    margin-bottom: 0.8rem;
  }
  .id-card {
    padding: 0.6rem 0.8rem;
    margin-bottom: 0.9rem;
  }
  .avatar {
    width: 52px;
    height: 52px;
  }
  .field {
    margin-bottom: 0.8rem;
  }
  .field input[type='text'],
  .field input[type='number'] {
    padding: 0.6rem 0.85rem;
  }
  .seg span {
    min-height: clamp(44px, 6vh, 60px);
  }
  .meter {
    margin-bottom: 0.75rem;
  }
  .panel-identity {
    justify-content: space-between;
  }
  .checklist {
    gap: clamp(0.4rem, 0.9vh, 0.7rem);
  }
  .check-tile {
    min-height: clamp(44px, 7vh, 72px);
    padding: 0.5rem 0.9rem;
  }
  .note {
    margin-top: 0.7rem;
    font-size: 0.82rem;
  }
  /* Stop strip: heading and symptom pills on one compact band */
  .stop-strip {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    padding: 0.65rem 1rem;
  }
  .stop-head {
    margin: 0;
    font-size: 0.88rem;
  }
  .stop-head strong {
    font-weight: 600;
  }
  .stop-list li {
    padding: 0.25rem 0.6rem;
    font-size: 0.8rem;
  }
  .launch-bar {
    position: static;
    margin: 0;
    padding: 0 0 max(0.9rem, env(safe-area-inset-bottom));
    background: none;
  }
  .btn-save {
    padding: 0.85rem 2rem;
  }
}

/* Short landscape screens (iPad mini / 10.2" with Safari toolbar) */
@media (orientation: landscape) and (min-width: 1000px) and (max-height: 720px) {
  .topbar {
    margin-bottom: 0.6rem;
    padding-bottom: 0.5rem;
  }
  .id-card {
    padding: 0.45rem 0.7rem;
    margin-bottom: 0.6rem;
  }
  .avatar {
    width: 42px;
    height: 42px;
  }
  .avatar-initials {
    font-size: 1rem;
  }
  .panel {
    padding: 0.8rem 1.1rem;
  }
  .panel-title {
    margin-bottom: 0.6rem;
  }
  .field {
    margin-bottom: 0.6rem;
  }
  .field > label,
  .field-legend {
    margin-bottom: 0.25rem;
  }
  .note {
    margin-top: 0.5rem;
  }
  .stop-strip {
    padding: 0.5rem 0.9rem;
  }
}

/* Mid-height landscape (iPad Air / 11" Pro / 10th gen full-screen): use the height */
@media (orientation: landscape) and (min-width: 1000px) and (min-height: 780px) {
  .check-tile {
    min-height: clamp(56px, 8.6vh, 72px);
  }
  .seg span {
    min-height: clamp(48px, 7vh, 60px);
  }
  .field input[type='text'],
  .field input[type='number'] {
    padding: 0.75rem 0.9rem;
  }
}

/* Tall landscape screens (iPad Pro 12.9"/13"): scale up rather than float */
@media (orientation: landscape) and (min-width: 1300px) and (min-height: 950px) {
  .console {
    gap: 1.25rem 1.75rem;
  }
  .panel {
    padding: 1.5rem 1.75rem;
  }
  .panel-title {
    font-size: 0.9rem;
    margin-bottom: 1.1rem;
  }
  .avatar {
    width: 76px;
    height: 76px;
  }
  .avatar-initials {
    font-size: 1.5rem;
  }
  .readout-value {
    font-size: 1.3rem;
  }
  .field > label,
  .field-legend,
  .readout-label {
    font-size: 0.72rem;
  }
  .field input[type='text'],
  .field input[type='number'] {
    font-size: 1.25rem;
    padding: 0.85rem 1rem;
  }
  .seg span {
    min-height: 68px;
    font-size: 1.05rem;
  }
  .check-tile {
    min-height: 88px;
    gap: 1.1rem;
    padding: 0.75rem 1.2rem;
  }
  .tick {
    width: 28px;
    height: 28px;
  }
  .tick svg {
    width: 18px;
    height: 18px;
  }
  .check-text {
    font-size: 1.15rem;
  }
  .note {
    font-size: 0.95rem;
  }
  .stop-strip {
    padding: 0.9rem 1.25rem;
  }
  .stop-head {
    font-size: 1rem;
  }
  .stop-list li {
    font-size: 0.92rem;
    padding: 0.35rem 0.8rem;
  }
  .btn-save {
    padding: 1.05rem 2.6rem;
    font-size: 0.95rem;
  }
  .launch-status {
    font-size: 1rem;
  }
}

/* ── Portrait / narrow fallback ── */
@media (max-width: 960px) {
  .intake-layout {
    padding: 1rem 1rem 0;
  }
  .topbar {
    grid-template-columns: 1fr auto;
  }
  .steps {
    grid-column: 1 / -1;
    grid-row: 2;
    justify-content: center;
  }
  .console {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas: 'p' 's' 'stop' 'bar';
  }
  .launch-bar {
    margin: 0 -1rem;
    padding: 1rem;
  }
  .segmented {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
