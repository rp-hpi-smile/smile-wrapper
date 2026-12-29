<template>
  <!-- .smile-module-smilefa: root that SmileFA's stylesheet is scoped to.
       display: contents keeps the layout exactly as without the wrapper. -->
  <div class="smile-module-smilefa" style="display: contents">
    <!-- rotate overlay: smilefa requires landscape ≥ 1024×768 -->
    <div id="rotate-overlay" class="rotate-overlay" role="alertdialog" aria-live="assertive">
      <div class="rotate-overlay__card">
        <div class="rotate-overlay__icon" aria-hidden="true"><SmileIcon name="rotate" /></div>
        <h2>Please rotate to landscape</h2>
        <p>This screen works in landscape on a tablet or desktop (minimum 1024×768).</p>
      </div>
    </div>

    <!-- App root — mirrors smilefa/index.html structure -->
    <main ref="mount" id="smilefa-app" class="app" aria-live="polite">
      <!-- Shared header; the chip follows the module's screen (phase messages). -->
      <SmileHeader module="Face" :active="step" aria-live="off" />
      <!-- S0 Welcome (shown first — user picks language, then Start → S2 setup) -->
      <section id="s0-welcome" class="screen" data-screen="s0" aria-label="Welcome">
        <div class="col smile-card col--left">
          <h2 data-i18n="s0.language">Language</h2>
          <div
            id="language-select"
            class="language-select"
            role="group"
            aria-label="Language selection"
          >
            <button class="lang-btn" data-lang="en" type="button">English</button>
            <button class="lang-btn" data-lang="zh" type="button">中文</button>
            <button class="lang-btn" data-lang="ms" type="button">Bahasa Melayu</button>
            <button class="lang-btn" data-lang="ta" type="button">தமிழ்</button>
          </div>
        </div>
        <div class="col smile-card col--center col--center-hero">
          <p class="brand-eyebrow" data-i18n="brand.eyebrow">SMILE</p>
          <h1 class="brand-title" data-i18n="s0.title">Facial Asymmetry Screen</h1>
          <p class="brand-sub" data-i18n="s0.subtitle">
            A screening aid — not a diagnostic device.
          </p>
          <button
            id="btn-start"
            class="btn btn--primary btn--lg smile-btn smile-btn--primary"
            type="button"
            data-i18n="s0.start"
          >
            Start
          </button>
          <div class="mode-select" role="group" aria-label="Mode">
            <label class="radio"
              ><input type="radio" name="mode" value="self_screen" checked />
              <span data-i18n="s0.mode.self">Self-screen</span></label
            >
            <label class="radio"
              ><input type="radio" name="mode" value="assisted" />
              <span data-i18n="s0.mode.assisted">Assisted</span></label
            >
          </div>
        </div>
        <div class="col smile-card col--right">
          <h2 data-i18n="s0.about">About</h2>
          <p class="disclaimer" data-i18n="s0.disclaimer">
            This tool measures facial movement asymmetry. It does not diagnose stroke. If symptoms
            are sudden, call 995 now.
          </p>
        </div>
      </section>

      <!-- S1 Consent — single-screen layout. Participant fields are pre-filled from
         Intake; only the consent ticks + Continue are needed. All IDs/names used
         by smilefa's welcome.js are unchanged. -->
      <section
        id="s1-consent"
        class="screen fa-consent"
        data-screen="s1"
        aria-label="Consent and symptoms"
        hidden
      >
        <!-- (S1's own header strip is replaced by the shared SmileHeader above.) -->

        <!-- 01 Consent -->
        <div class="fc-card smile-card fc-card--consent">
          <h2 class="fc-title"><span>01</span> <i data-i18n="s1.consent">Consent</i></h2>
          <!-- Start screen skipped (Intake set the language): show what it set
               and a way back to it. -->
          <p v-if="startSkipped" class="fc-start-line">
            <span>{{ startSummary }}</span>
            <button type="button" class="host-change" @click="openStart">Change</button>
          </p>
          <p class="fc-privacy">
            <span class="fc-privacy__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z" />
                <path d="M9 12l2 2 4-4" />
              </svg>
            </span>
            <span data-i18n="s1.consentText"
              >Processing happens on this device. No video or images leave the browser.</span
            >
          </p>

          <label class="fc-tile fc-tile--req">
            <input type="checkbox" id="m12-consent" />
            <span class="fc-tick" aria-hidden="true"
              ><svg viewBox="0 0 16 16"><path d="M3 8.5l3.2 3L13 4.5" /></svg
            ></span>
            <span class="fc-tile__text" data-i18n="s1.agree">I understand and consent (PDPA)</span>
            <span class="fc-tag smile-chip smile-chip--info">PDPA</span>
          </label>

          <label class="fc-tile">
            <input type="checkbox" id="consent-datashare" />
            <span class="fc-tick" aria-hidden="true"
              ><svg viewBox="0 0 16 16"><path d="M3 8.5l3.2 3L13 4.5" /></svg
            ></span>
            <span class="fc-tile__text" data-i18n="s1.dataShare"
              >I consent to de-identified results being sent to a secure research spreadsheet</span
            >
          </label>

          <div id="emergency-banner" class="emergency-banner fc-emergency" role="alert" hidden>
            <strong data-i18n="emergency.title">Call 995 now</strong>
            <p data-i18n="emergency.fast">
              FAST: Face drooping, Arm weakness, Speech difficulty — Time to call 995.
            </p>
          </div>

          <div class="fc-go">
            <p class="fc-go__status" aria-hidden="true">
              <span class="fc-wait"
                ><svg viewBox="0 0 24 24">
                  <rect x="5" y="11" width="14" height="10" rx="2" />
                  <path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg
              ></span>
              <span class="fc-ready"
                ><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg
              ></span>
            </p>
            <button
              id="btn-to-setup"
              class="btn btn--primary fc-btn smile-btn smile-btn--primary"
              type="button"
              disabled
            >
              <span data-i18n="s1.continue">Continue</span> <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>

        <!-- 02 Participant (pre-filled from Intake, still editable) -->
        <fieldset class="fc-card smile-card fc-card--details">
          <legend class="fc-title">
            <span>02</span> <i data-i18n="s1.symptoms">Symptoms &amp; history</i>
            <em class="fc-badge" title="Pre-filled from intake" aria-label="Pre-filled from intake"
              ><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5" /></svg
            ></em>
          </legend>

          <div class="fc-grid">
            <div class="fc-field fc-field--name">
              <!-- With an Intake session the participant ID is shown read-only; the
                 hidden #participant-name still holds the full name SmileFA records. -->
              <template v-if="sessionStore.participant_id">
                <label class="fc-label" for="participant-id-display">Participant ID</label>
                <input
                  type="text"
                  id="participant-id-display"
                  class="select fc-input host-locked-id"
                  :value="sessionStore.participant_id"
                  readonly
                />
              </template>
              <label
                v-show="!sessionStore.participant_id"
                class="fc-label"
                for="participant-name"
                data-i18n="s1.name"
                >Full name</label
              >
              <input
                v-show="!sessionStore.participant_id"
                type="text"
                id="participant-name"
                class="select fc-input"
                placeholder="Your full name"
                data-i18n-ph="s1.namePlaceholder"
                autocomplete="name"
              />
            </div>
            <div class="fc-field fc-field--yob">
              <label class="fc-label" for="participant-yob" data-i18n="s1.yob">Year of birth</label>
              <input
                type="number"
                id="participant-yob"
                class="select fc-input"
                inputmode="numeric"
                min="1900"
                max="2100"
                step="1"
                placeholder="e.g. 1985"
                data-i18n-ph="s1.yobPlaceholder"
              />
            </div>

            <div class="fc-field fc-field--full">
              <span class="fc-label" data-i18n="s1.gender">Gender</span>
              <div class="fc-seg" role="radiogroup" aria-label="Gender">
                <label
                  ><input type="radio" name="gender" value="male" /><span data-i18n="s1.gender.male"
                    >Male</span
                  ></label
                >
                <label
                  ><input type="radio" name="gender" value="female" /><span
                    data-i18n="s1.gender.female"
                    >Female</span
                  ></label
                >
                <label
                  ><input type="radio" name="gender" value="prefer_not" /><span
                    data-i18n="s1.gender.na"
                    >Prefer not to say</span
                  ></label
                >
              </div>
            </div>

            <div class="fc-field fc-field--full">
              <label class="fc-label" for="m10-onset" data-i18n="s1.m10"
                >Sudden symptoms now?</label
              >
              <select id="m10-onset" class="select fc-input fc-select">
                <option value="none" data-i18n="s1.m10.none">No</option>
                <option value="sudden_now" data-i18n="s1.m10.sudden">Yes — sudden, now</option>
                <option value="earlier" data-i18n="s1.m10.earlier">Earlier</option>
                <option value="unknown" data-i18n="s1.m10.unknown">Unknown</option>
              </select>
            </div>

            <fieldset class="fc-field fc-field--full confounders fc-conf">
              <legend class="fc-label">
                <i data-i18n="s1.m11">Confounders</i>
              </legend>
              <div class="fc-chips">
                <label
                  ><input type="checkbox" name="m11" value="glasses" /><span
                    data-i18n="s1.m11.glasses"
                    >Glasses</span
                  ></label
                >
                <label
                  ><input type="checkbox" name="m11" value="facial_hair" /><span
                    data-i18n="s1.m11.facialHair"
                    >Facial hair</span
                  ></label
                >
                <label
                  ><input type="checkbox" name="m11" value="dentures_braces" /><span
                    data-i18n="s1.m11.dentures"
                    >Dentures / braces</span
                  ></label
                >
                <label
                  ><input type="checkbox" name="m11" value="prev_palsy" /><span
                    data-i18n="s1.m11.prevPalsy"
                    >Previous facial palsy</span
                  ></label
                >
                <label
                  ><input type="checkbox" name="m11" value="prev_stroke" /><span
                    data-i18n="s1.m11.prevStroke"
                    >Previous stroke</span
                  ></label
                >
                <label
                  ><input type="checkbox" name="m11" value="botox_filler" /><span
                    data-i18n="s1.m11.botox"
                    >Recent Botox / filler</span
                  ></label
                >
                <label
                  ><input type="checkbox" name="m11" value="facial_surgery" /><span
                    data-i18n="s1.m11.surgery"
                    >Facial surgery</span
                  ></label
                >
              </div>
            </fieldset>
          </div>
        </fieldset>
      </section>

      <!-- S2 Setup — same camera-first layout as S3: large stage + slim right rail.
         All element IDs used by smilefa's JS are unchanged. -->
      <section id="s2-setup" class="screen fa-test" data-screen="s2" aria-label="Setup" hidden>
        <div class="fa-stage-wrap">
          <div class="fa-stage-box">
            <div class="camera-stage fa-stage smile-camera-stage">
              <video id="setup-video" class="camera-video" playsinline muted></video>
              <canvas id="setup-overlay" class="camera-overlay"></canvas>
              <div class="guide-oval" aria-hidden="true"></div>

              <span class="fa-corner fa-corner--tl" aria-hidden="true"></span>
              <span class="fa-corner fa-corner--tr" aria-hidden="true"></span>
              <span class="fa-corner fa-corner--bl" aria-hidden="true"></span>
              <span class="fa-corner fa-corner--br" aria-hidden="true"></span>
              <span class="fa-live" aria-hidden="true"
                ><i></i><b data-i18n="fa.live">Live · Face mesh</b></span
              >
            </div>
          </div>
          <!-- One plain-language action for the first failing check (ui/setup.js). -->
          <p id="setup-hint" class="fa-setup-hint is-empty" role="status" aria-live="polite"></p>
        </div>

        <aside class="fa-rail">
          <div class="fa-card smile-card fa-card--gates">
            <h2 class="fa-card__title">
              <span>01</span> <i data-i18n="s2.checks">Quality checks</i>
            </h2>
            <ul id="gate-checklist" class="gate-list" aria-live="polite">
              <li data-gate="face">
                <span class="gate-tick" aria-hidden="true">•</span>
                <b data-i18n="gate.face">Face detected</b>
              </li>
              <li data-gate="distance">
                <span class="gate-tick" aria-hidden="true">•</span>
                <b data-i18n="gate.distance">Distance</b>
              </li>
              <li data-gate="pose">
                <span class="gate-tick" aria-hidden="true">•</span>
                <b data-i18n="gate.pose">Head pose</b>
              </li>
              <li data-gate="lighting">
                <span class="gate-tick" aria-hidden="true">•</span>
                <b data-i18n="gate.lighting">Lighting level</b>
              </li>
              <li data-gate="lighting_balance">
                <span class="gate-tick" aria-hidden="true">•</span>
                <b data-i18n="gate.lightingBalance">Lighting balance</b>
              </li>
              <li data-gate="fps">
                <span class="gate-tick" aria-hidden="true">•</span>
                <b data-i18n="gate.fps">Frame rate</b>
              </li>
            </ul>
          </div>

          <div class="fa-card smile-card fa-card--tips">
            <h2 class="fa-card__title"><span>02</span> <i data-i18n="s2.tips">Tips</i></h2>
            <!-- Operator menu (top-right of this card): the offline video input
                 lives here, out of the participant's way. -->
            <details class="fa-opmenu">
              <summary class="fa-opmenu__btn" aria-label="Operator menu">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="5" cy="12" r="2" />
                  <circle cx="12" cy="12" r="2" />
                  <circle cx="19" cy="12" r="2" />
                </svg>
              </summary>
              <div class="fa-opmenu__panel">
                <label class="field" for="video-file" data-i18n="s2.offline"
                  >Offline: load a video file</label
                >
                <input type="file" id="video-file" accept="video/*" class="select" />
              </div>
            </details>
            <ul class="tips">
              <li data-i18n="s2.tip.light">Face an even light source; avoid side lighting.</li>
              <li data-i18n="s2.tip.glasses">Remove glasses if possible.</li>
              <li data-i18n="s2.tip.fill">Fill the oval; sit upright.</li>
            </ul>
          </div>

          <button
            id="btn-begin-test"
            class="btn btn--primary fa-begin smile-btn smile-btn--primary"
            type="button"
            disabled
            data-i18n="s2.begin"
          >
            Begin test
          </button>
        </aside>
      </section>

      <!-- S3 Test — camera-first layout: large stage + slim right rail.
         All element IDs used by smilefa's JS are unchanged. -->
      <section id="s3-test" class="screen fa-test" data-screen="s3" aria-label="Test" hidden>
        <div class="fa-stage-wrap">
          <div class="camera-stage fa-stage smile-camera-stage">
            <video id="test-video" class="camera-video" playsinline muted></video>
            <canvas id="test-overlay" class="camera-overlay"></canvas>

            <span class="fa-corner fa-corner--tl" aria-hidden="true"></span>
            <span class="fa-corner fa-corner--tr" aria-hidden="true"></span>
            <span class="fa-corner fa-corner--bl" aria-hidden="true"></span>
            <span class="fa-corner fa-corner--br" aria-hidden="true"></span>
            <span class="fa-live" aria-hidden="true"
              ><i></i><b data-i18n="fa.live">Live · Face mesh</b></span
            >

            <div
              id="countdown-ring"
              class="countdown-ring smile-camera-stage__timer"
              aria-hidden="true"
            ></div>

            <div class="fa-hud smile-camera-stage__instruction">
              <img id="pictogram" class="pictogram" alt="" />
              <p id="instruction" class="instruction" aria-live="assertive"></p>
            </div>

            <!-- Test paused: which check caused it and what to do, then 3-2-1
                 before resuming (ui/test.js). -->
            <div id="pause-overlay" class="fa-pause" role="alert" hidden>
              <p class="fa-pause__title"></p>
              <p class="fa-pause__action"></p>
              <p class="fa-pause__count" aria-hidden="true"></p>
            </div>
          </div>
        </div>

        <aside class="fa-rail">
          <div class="fa-card smile-card fa-card--phases">
            <h2 class="fa-card__title"><span>01</span> Phases</h2>
            <ol id="phase-list" class="phase-list"></ol>
            <div class="quality-meter" aria-label="Measurement quality">
              <span class="quality-meter__label">Quality</span>
              <div class="quality-meter__bar">
                <div id="quality-fill" class="quality-meter__fill"></div>
              </div>
            </div>
          </div>

          <div class="fa-card smile-card fa-card--expr">
            <h2 class="fa-card__title"><span>02</span> Expression</h2>
            <div class="fa-chart">
              <canvas id="emotion-chart" class="chart"></canvas>
            </div>
            <!-- Not drawn by LiveCharts today; kept in the DOM for compatibility. -->
            <canvas id="commissure-chart" class="chart chart--mini" hidden></canvas>
            <canvas id="brow-chart" class="chart chart--mini" hidden></canvas>
          </div>
        </aside>
      </section>

      <!-- S4 Public result -->
      <section
        id="s4-public"
        class="screen screen--result"
        data-screen="s4"
        aria-label="Result"
        hidden
      >
        <header class="result-header">
          <div class="result-header__brand">
            <span class="result-header__logo">SMILE</span>
            <span class="result-header__sub">Facial Asymmetry Screen</span>
          </div>
          <div class="result-header__org">Republic Polytechnic</div>
        </header>
        <div class="result-grid">
          <div class="result-card smile-card result-card--verdict">
            <div id="indicator" class="indicator" role="status" data-state="green">
              <span class="indicator__dot" aria-hidden="true"></span>
              <span id="indicator-label" class="indicator__label"></span>
            </div>
            <div class="score-ring" aria-label="Asymmetry score">
              <svg viewBox="0 0 120 120" width="150" height="150">
                <circle class="score-ring__track" cx="60" cy="60" r="52" />
                <!-- Healthy range (0 to the thresholds.json border) and band marks. -->
                <circle
                  id="score-ring-healthy"
                  class="score-ring__healthy"
                  cx="60"
                  cy="60"
                  r="58"
                />
                <g id="score-ring-marks"></g>
                <circle id="score-ring-fill" class="score-ring__fill" cx="60" cy="60" r="52" />
              </svg>
              <div class="score-ring__label">
                <span class="score-ring__score"
                  ><span id="score-value" class="score-ring__value">0</span
                  ><span class="score-ring__scale">/ 100</span></span
                >
                <span class="score-ring__unit">SMILE-FAI</span>
              </div>
            </div>
            <p class="score-ring__note">
              Lower is more symmetrical
              <span id="score-healthy-range" class="score-ring__range"></span>
            </p>
            <p id="public-message" class="public-message"></p>
            <p id="affected-side" class="affected-side"></p>
          </div>
          <div class="result-card smile-card result-card--diagram">
            <h3 class="result-card__title">Affected region</h3>
            <div id="face-diagram" class="face-diagram" aria-label="Affected region diagram"></div>
          </div>
          <div class="result-card smile-card result-card--details">
            <a href="tel:995" id="emergency-cta" class="emergency-cta" role="button">
              <span class="emergency-cta__icon" aria-hidden="true"><SmileIcon name="phone" /></span>
              <span class="emergency-cta__text">If symptoms are sudden, call 995 now</span>
            </a>
            <h3 class="result-card__title">Key measurements</h3>
            <ul id="key-metrics" class="key-metrics"></ul>
            <h3 class="result-card__title">Interpretation</h3>
            <ul id="interpretation" class="interpretation"></ul>
            <div class="result-actions">
              <button
                id="btn-next-test"
                class="btn btn--primary smile-btn smile-btn--primary"
                type="button"
                disabled
                @click="goToNextTest"
              >
                Next test →
              </button>
              <button
                id="btn-repeat"
                class="btn btn--outline smile-btn smile-btn--secondary"
                type="button"
                disabled
              >
                Repeat test
              </button>
              <button
                id="btn-save-baseline"
                class="btn btn--outline smile-btn smile-btn--secondary"
                type="button"
                disabled
              >
                Save as baseline
              </button>
            </div>
          </div>
        </div>
        <p class="result-footer">
          Screening aid, not a diagnostic device. Research use only. Thresholds provisional.
        </p>
      </section>

      <!-- S5 Clinician view -->
      <section
        id="s5-clinician"
        class="screen screen--full"
        data-screen="s5"
        aria-label="Clinician view"
        hidden
      >
        <div class="clin-topbar">
          <button
            id="btn-clin-back"
            class="btn btn--ghost smile-btn smile-btn--secondary"
            type="button"
          >
            ← Back to result
          </button>
          <div class="clin-topbar__actions">
            <button id="btn-export-json" class="btn smile-btn smile-btn--secondary" type="button">
              Export JSON
            </button>
            <button id="btn-export-csv" class="btn smile-btn smile-btn--secondary" type="button">
              Export CSV
            </button>
            <button id="btn-print" class="btn smile-btn smile-btn--secondary" type="button">
              Print report
            </button>
          </div>
        </div>
        <div class="tabs" role="tablist">
          <button class="tab" role="tab" aria-selected="true" data-tab="summary">Summary</button>
          <button class="tab" role="tab" aria-selected="false" data-tab="metrics">Metrics</button>
          <button class="tab" role="tab" aria-selected="false" data-tab="emotion">Emotion</button>
        </div>
        <div class="tab-panels">
          <div class="tab-panel" data-panel="summary"></div>
          <div class="tab-panel" data-panel="metrics" hidden></div>
          <div class="tab-panel" data-panel="emotion" hidden></div>
        </div>
      </section>

      <!-- S6 History -->
      <section id="s6-history" class="screen" data-screen="s6" aria-label="History" hidden>
        <div class="col smile-card col--left">
          <h2>Sessions</h2>
          <ul id="session-list" class="session-list"></ul>
        </div>
        <div class="col smile-card col--center">
          <h2>Baseline trends</h2>
          <canvas id="trend-chart" class="chart"></canvas>
        </div>
        <div class="col smile-card col--right">
          <button id="btn-export-all" class="btn smile-btn smile-btn--secondary" type="button">
            Export all
          </button>
          <button
            id="btn-delete-all"
            class="btn btn--danger smile-btn smile-btn--danger"
            type="button"
          >
            Delete all data
          </button>
        </div>
      </section>
    </main>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
// Loaded as text and attached only while this view is mounted, so SmileFa's
// global rules (html/body, headings, buttons, inputs) don't leak.
import smileFaCss from '@/modules/smilefa/css/app.css?inline'
import { attachViewStyles } from '@/utils/viewStyles.js'
import { useCameraGuard } from '@/composables/useCameraGuard'
import { useSessionStore } from '@/stores/session.js'
import { toSmileFaGender, yearOfBirthFromAge } from '@/utils/participant.js'
import { SESSION_LANGUAGES } from '@/utils/session.js'
import { registerModuleReset } from '@/utils/newParticipant.js'
import SmileHeader from '@/components/smile/SmileHeader.vue'
import SmileIcon from '@/components/smile/SmileIcon.vue'
import { useModuleStep } from '@/composables/useModuleStep'

const mount = ref(null)
// Header chip, from the step field of the module's phase messages.
const step = useModuleStep('details')
const router = useRouter()
const sessionStore = useSessionStore()

// Next module in the hub order (Face → Speech → Pupil → Arm).
function goToNextTest() {
  router.push({ name: 'speech' })
}
// Stops the camera if the module left a stream running.
useCameraGuard()

// The module keeps the participant's details and last result in a singleton that
// outlives this view; clear them for a new participant.
registerModuleReset('smilefa', async () => {
  const { resetParticipantState } = await import('@/modules/smilefa/js/state.js')
  resetParticipantState()
})

// Attach during setup so the styles are present for the first render.
const detachStyles = attachViewStyles([smileFaCss], 'smilefa')
onUnmounted(detachStyles)

/**
 * Pre-fill the S1 participant inputs from the session store and fire the events
 * SmileFA listens to so its validation refreshes. Fields stay editable and the
 * consent checkboxes are left for the participant (setParticipant() would mark
 * consent as given, so it is deliberately not used here).
 */
function prefillParticipant() {
  const root = mount.value
  if (!root) return
  const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }))

  const nameInput = root.querySelector('#participant-name')
  if (nameInput && sessionStore.full_name) {
    nameInput.value = sessionStore.full_name
    fire(nameInput, 'input')
  }

  const yob = yearOfBirthFromAge(sessionStore.age)
  const yobInput = root.querySelector('#participant-yob')
  if (yobInput && yob !== undefined) {
    yobInput.value = String(yob)
    fire(yobInput, 'input')
  }

  const gender = toSmileFaGender(sessionStore.sex)
  const genderInput = gender && root.querySelector(`input[name="gender"][value="${gender}"]`)
  if (genderInput) {
    genderInput.checked = true
    fire(genderInput, 'change')
  }
}

/**
 * Apply the Intake language and show it read-only on S0 with a "Change" link
 * that brings back SmileFA's own language buttons for this run.
 */
async function applySessionLanguage() {
  const root = mount.value
  const lang = sessionStore.language
  if (!root || !lang) return false
  const [{ SUPPORTED, setLanguage, getLang }, { setVoiceLang }, { state }] = await Promise.all([
    import('@/modules/smilefa/js/i18n.js'),
    import('@/modules/smilefa/js/voice.js'),
    import('@/modules/smilefa/js/state.js'),
  ])
  if (!SUPPORTED.includes(lang)) return false
  await setLanguage(lang)
  state.lang = getLang()
  setVoiceLang(state.lang)

  const select = root.querySelector('#language-select')
  if (!select) return true
  const buttons = select.querySelectorAll('.lang-btn')
  buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === state.lang)))
  const label = select.querySelector(`.lang-btn[data-lang="${state.lang}"]`)?.textContent ?? lang

  const readout = document.createElement('div')
  readout.className = 'host-locked-lang'
  const value = document.createElement('span')
  value.className = 'host-locked-lang__value'
  value.textContent = label
  const change = document.createElement('button')
  change.type = 'button'
  change.className = 'host-change'
  change.setAttribute('aria-label', 'Change language')
  change.textContent = 'Change'
  change.addEventListener('click', () => {
    select.hidden = false
    readout.remove()
    select.querySelector('[aria-pressed="true"]')?.focus()
  })
  readout.append(value, change)
  select.hidden = true
  select.before(readout)
  return true
}

onMounted(async () => {
  const { init } = await import('@/modules/smilefa/js/app.js')

  await init(mount.value, {
    sessionId: sessionStore.session_id,
    onComplete: (result) => {
      // TODO (Task 4): write result to Pinia and navigate to hub
      // sessionStore.results.smilefa = result
      // router.push('/hub')
      console.log('[SmileFaView] test complete', result)
    },
  })

  // Listeners are wired by init(), so pre-fill afterwards.
  prefillParticipant()
  const languageApplied = await applySessionLanguage()
  if (languageApplied) await skipStartScreen()
})

/*
 * Start screen (S0) skip: when an operator saved Intake (participant
 * registered) and Intake set a supported language, open on S1 consent in
 * Assisted mode. The consent ticks stay with the participant. "Change" on S1
 * brings S0 back; Repeat test lands on S1 again unless S0 was asked for.
 */
const startSkipped = ref(false)
const startSummary = ref('')
let showStart = false
let offScreenChange = null
let showModuleScreen = null

async function skipStartScreen() {
  const root = mount.value
  if (!root || !sessionStore.participant_id) return
  const { showScreen, onScreenChange } = await import('@/modules/smilefa/js/state.js')

  const assisted = root.querySelector('input[name="mode"][value="assisted"]')
  if (assisted) {
    assisted.checked = true
    assisted.dispatchEvent(new Event('change', { bubbles: true }))
  }
  const lang = SESSION_LANGUAGES.find((l) => l.code === sessionStore.language)
  startSummary.value = `${lang ? lang.label : sessionStore.language} · Assisted`
  startSkipped.value = true

  offScreenChange = onScreenChange((screen) => {
    if (screen !== 's0') {
      showStart = false
      return
    }
    // Repeat test returns to S0; go on to S1 unless "Change" asked for S0.
    if (!showStart) queueMicrotask(() => showScreen('s1'))
  })
  showModuleScreen = showScreen
  showScreen('s1')
}

function openStart() {
  showStart = true
  showModuleScreen?.('s0')
}

onUnmounted(() => offScreenChange?.())

// onUnmounted(() => {
//   // Clean up the global wrapper callback to avoid stale references.
//   if (window.__smileWrapper) {
//     delete window.__smileWrapper.onSmileFaComplete
//   }
// })
</script>

<style>
/*
 * Cancel the hub's 2rem content padding so the smilefa 3-column grid
 * fills the full content-pane width edge-to-edge.
 *
 * The hub .content has `flex: 1; padding: 2rem` but no `overflow: hidden`,
 * so negative margins safely pull #smilefa-app out to the padding edges.
 * calc(100% + 4rem) restores the full width (2rem reclaimed on each side).
 *
 * Height: overrides smilefa's own `.app { height: 100dvh }` with the hub's
 * visible height, so the safe-area padding of the Home Screen app is not
 * counted twice.
 */
#smilefa-app {
  margin: -2rem;
  /* 1024 px iPad with the full 200 px menu leaves 824 px. */
  min-width: 800px;
  /* Visible viewport inside the hub; replaces smilefa's own .app 100dvh. */
  height: var(--smile-safe-h, 100vh);
  box-sizing: border-box;
  /* Header on top, the visible screen fills the rest. */
  display: flex;
  flex-direction: column;
  align-items: stretch;
  overflow: visible;
}
/* The result screen's own SMILE header is replaced on screen by the shared one. */
@media screen {
  #smilefa-app .result-header {
    display: none;
  }
}
/* Shared header runs edge to edge over SmileFA's .app padding. */
#smilefa-app > .smile-header {
  margin: calc(var(--gap) * -1) calc(var(--gap) * -1) var(--gap);
}
#smilefa-app > .screen {
  flex: 1;
  min-height: 0;
  height: auto;
}

/* Pronator's `.app::before` draws a fixed grid overlay; not wanted here. */
#smilefa-app::before {
  content: none;
}

/* Participant ID from Intake: read-only. */
#smilefa-app .host-locked-id {
  color: var(--smile-cyan);
  border-style: dashed;
  background: rgb(var(--smile-cyan-rgb) / 0.04);
  cursor: default;
}

/* Language set in Intake: read-only on S0 until "Change" is tapped. */
#smilefa-app #language-select[hidden] {
  display: none;
}
#smilefa-app .host-locked-lang {
  display: flex;
  align-items: center;
  gap: 1rem;
  min-height: 48px;
  padding: 0.5rem 0.9rem;
  border: 1px dashed rgb(var(--smile-cyan-rgb) / 0.45);
  border-radius: 6px;
  background: rgb(var(--smile-cyan-rgb) / 0.04);
}
#smilefa-app .host-locked-lang__value {
  font-weight: 600;
  color: var(--smile-cyan);
}
#smilefa-app .host-locked-lang .host-change,
#smilefa-app .fc-start-line .host-change {
  margin-left: auto;
  min-height: 0;
  padding: 0.25rem 0;
  border: 0;
  background: none;
  box-shadow: none;
  color: var(--smile-cyan);
  font-size: 0.85rem;
  text-decoration: underline;
  text-transform: none;
  letter-spacing: 0.02em;
  cursor: pointer;
}

/*
 * Vite keeps every visited view's CSS loaded, and PLR defines a global
 * `.screen { display: none }` (shown only with `.active`). It has the same
 * specificity as smilefa's `.screen`, so whichever stylesheet loaded last won
 * and SmileFa's screens could vanish. The ID prefix makes these always win.
 */
#smilefa-app .screen {
  display: grid;
}
#smilefa-app .screen--result,
#smilefa-app .screen--full {
  display: flex;
}
#smilefa-app .screen[hidden] {
  display: none;
}

/* ======================================================================
 * S3 Test — camera-first layout
 * ID-prefixed so these always win over smilefa's app.css.
 * ==================================================================== */
:is(#s2-setup, #s3-test).fa-test {
  grid-template-columns: minmax(0, 1fr) clamp(250px, 27%, 340px);
  gap: 14px;
}

/* Stage area: sized with container units so the camera fills the space.
   object-fit: cover crops the sides on a tall stage; the guide oval is 46%
   of the video width, so the stage must stay ≥ 0.82 wide:tall (we use 0.84)
   to keep the oval fully in view. Upper bound 16:9 so nothing is cropped
   vertically. */
:is(#s2-setup, #s3-test) .fa-stage-wrap {
  container-type: size;
  min-width: 0;
  min-height: 0;
  display: grid;
  place-items: center;
}
:is(#s2-setup, #s3-test) .fa-stage {
  aspect-ratio: auto;
  width: min(100cqw, 100cqh * 16 / 9);
  height: min(100cqh, 100cqw / 0.84);
}

/* HUD corner brackets */
:is(#s2-setup, #s3-test) .fa-corner {
  position: absolute;
  width: 34px;
  height: 34px;
  border: 0 solid var(--cyan);
  filter: drop-shadow(0 0 6px rgb(var(--smile-cyan-rgb) / 0.7));
  pointer-events: none;
  z-index: 2;
}
:is(#s2-setup, #s3-test) .fa-corner--tl {
  top: 14px;
  left: 14px;
  border-top-width: 3px;
  border-left-width: 3px;
  border-top-left-radius: 6px;
}
:is(#s2-setup, #s3-test) .fa-corner--tr {
  top: 14px;
  right: 14px;
  border-top-width: 3px;
  border-right-width: 3px;
  border-top-right-radius: 6px;
}
:is(#s2-setup, #s3-test) .fa-corner--bl {
  bottom: 14px;
  left: 14px;
  border-bottom-width: 3px;
  border-left-width: 3px;
  border-bottom-left-radius: 6px;
}
:is(#s2-setup, #s3-test) .fa-corner--br {
  bottom: 14px;
  right: 14px;
  border-bottom-width: 3px;
  border-right-width: 3px;
  border-bottom-right-radius: 6px;
}

:is(#s2-setup, #s3-test) .fa-live {
  position: absolute;
  top: 24px;
  left: 60px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 12px;
  font-family: var(--font-display);
  font-size: 11px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--cyan);
  background: rgb(var(--smile-bg-rgb) / 0.6);
  border: 1px solid rgb(var(--smile-cyan-rgb) / 0.35);
  border-radius: 999px;
  backdrop-filter: blur(6px);
}
:is(#s2-setup, #s3-test) .fa-live b {
  font-weight: inherit;
}
:is(#s2-setup, #s3-test) .fa-card__title i {
  font-style: normal;
}
:is(#s2-setup, #s3-test) .fa-live i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--red);
  box-shadow: 0 0 8px var(--red);
  animation: fa-blink 1.6s ease-in-out infinite;
}
@keyframes fa-blink {
  50% {
    opacity: 0.3;
  }
}

/* Countdown: shared top-right timer slot (.smile-camera-stage__timer).
   These reset the ring look from smilefa/css/app.css. */
#s3-test .countdown-ring {
  top: var(--smile-sp-24);
  right: var(--smile-sp-24);
  z-index: 4;
  display: block;
  width: auto;
  height: auto;
  border: 1px solid var(--smile-line);
  border-radius: 999px;
  background: rgb(var(--smile-bg-rgb) / 0.75);
  box-shadow: none;
  color: var(--smile-cyan);
  font-size: var(--smile-fs-20);
}
#s3-test .countdown-ring:empty {
  display: none;
}

/* Instruction HUD: shared bottom instruction bar
   (.smile-camera-stage__instruction), pictogram beside the text. */
:is(#s2-setup, #s3-test) .fa-hud {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--smile-sp-12);
}
/* No empty bar between phases. */
:is(#s2-setup, #s3-test) .fa-hud:has(.instruction:empty):has(.pictogram:not([src])) {
  display: none;
}
:is(#s2-setup, #s3-test) .fa-hud .pictogram {
  flex-shrink: 0;
  margin: 0;
  width: 48px;
  height: 48px;
  max-height: none;
  padding: 6px;
  border-radius: 50%;
  background: rgb(var(--smile-cyan-rgb) / 0.08);
  border: 1px solid rgb(var(--smile-cyan-rgb) / 0.45);
  box-shadow: 0 0 14px rgb(var(--smile-cyan-rgb) / 0.3);
}
:is(#s2-setup, #s3-test) .fa-hud .pictogram:not([src]) {
  display: none;
}
:is(#s2-setup, #s3-test) .fa-hud .instruction {
  margin: 0;
  min-height: 0;
  text-align: center;
  font-size: inherit;
  line-height: inherit;
  color: inherit;
}

/* Right rail */
:is(#s2-setup, #s3-test) .fa-rail {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
:is(#s2-setup, #s3-test) .fa-card {
  position: relative;
  padding: 16px 18px;
}
:is(#s2-setup, #s3-test) .fa-card::after {
  content: '';
  position: absolute;
  top: 0;
  left: calc(100% - 16px);
  width: 22.6px;
  height: 1px;
  background: var(--cyan);
  box-shadow: 0 0 6px var(--cyan);
  transform-origin: top left;
  transform: rotate(45deg);
}
:is(#s2-setup, #s3-test) .fa-card--phases {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: auto;
}
:is(#s2-setup, #s3-test) .fa-card--expr {
  flex: 0 0 auto;
}
:is(#s2-setup, #s3-test) .fa-card__title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 12px;
  font-family: var(--font-display);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--text);
  text-shadow: none;
}
:is(#s2-setup, #s3-test) .fa-card__title span {
  color: var(--orange);
  text-shadow: 0 0 8px rgb(var(--smile-orange-rgb) / 0.5);
}

/* Phase stepper */
#s3-test .phase-list {
  counter-reset: phase;
  list-style: none;
  margin: 0;
  padding: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
}
/* Steps share the card height evenly (capped), so the card never looks empty */
#s3-test .phase-list li {
  counter-increment: phase;
  position: relative;
  flex: 1 1 0;
  max-height: 96px;
  display: flex;
  align-items: center;
  min-height: 32px;
  padding: 6px 8px 6px 40px;
  margin-bottom: 0;
  font-size: clamp(13px, 1.7vh, 16px);
  line-height: 1.3;
  color: var(--text-mute);
  border-radius: 8px;
  transition:
    background 0.2s,
    color 0.2s;
}
/* node */
#s3-test .phase-list li::before {
  content: counter(phase);
  position: absolute;
  left: 6px;
  top: 50%;
  transform: translateY(-50%);
  width: 24px;
  height: 24px;
  display: grid;
  place-items: center;
  font-family: var(--font-display);
  font-size: 11px;
  font-weight: 700;
  color: var(--text-mute);
  background: var(--panel-2);
  border: 1px solid var(--line);
  border-radius: 50%;
  z-index: 1;
}
/* connector */
#s3-test .phase-list li:not(:last-child)::after {
  content: '';
  position: absolute;
  left: 18px;
  top: calc(50% + 12px);
  height: calc(100% - 24px);
  width: 1px;
  background: var(--line);
}
#s3-test .phase-list li.is-done {
  color: var(--text-dim);
}
#s3-test .phase-list li.is-done::before {
  content: '✓';
  color: var(--bg);
  background: var(--green);
  border-color: var(--green);
  box-shadow: 0 0 8px rgb(var(--smile-green-rgb) / 0.5);
}
#s3-test .phase-list li.is-done::after {
  background: var(--green);
  box-shadow: 0 0 4px rgb(var(--smile-green-rgb) / 0.6);
}
#s3-test .phase-list li.is-active {
  color: #fff;
  font-weight: 600;
  background: rgb(var(--smile-cyan-rgb) / 0.1);
  box-shadow: inset 2px 0 0 var(--cyan);
}
#s3-test .phase-list li.is-active::before {
  color: var(--bg);
  background: var(--cyan);
  border-color: var(--cyan);
  box-shadow: 0 0 12px rgb(var(--smile-cyan-rgb) / 0.8);
}

/* Quality */
#s3-test .quality-meter {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--line-soft);
}
#s3-test .quality-meter__label {
  font-family: var(--font-display);
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--text-mute);
}
#s3-test .quality-meter__bar {
  height: 6px;
  border: 0;
  background: rgb(var(--smile-cyan-rgb) / 0.1);
  margin-top: 8px;
}
#s3-test .quality-meter__fill {
  box-shadow: 0 0 10px currentColor;
}

/* Expression chart — Chart.js sizes the canvas from this box's width */
:is(#s2-setup, #s3-test) .fa-chart {
  position: relative;
  width: 100%;
}
:is(#s2-setup, #s3-test) .fa-chart .chart {
  margin: 0;
}

/* S2 Setup: quality checks styled like the S3 phase stepper */
#s2-setup .fa-card--gates {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: auto;
}
#s2-setup .fa-card--tips {
  flex: 0 0 auto;
}
#s2-setup .gate-list {
  flex: 1;
  display: flex;
  flex-direction: column;
}
#s2-setup .gate-list li {
  flex: 1 1 0;
  min-height: 32px;
  max-height: 64px;
  padding: 4px 8px;
  font-size: clamp(13px, 1.7vh, 16px);
  line-height: 1.3;
  color: var(--text-dim);
  border-radius: 8px;
}
#s2-setup .gate-list b {
  font-weight: inherit;
}
#s2-setup .gate-tick {
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  display: grid;
  place-items: center;
  font-family: var(--font-display);
  font-size: 12px;
  color: var(--text-mute);
  background: var(--panel-2);
  border: 1px solid var(--line);
  border-radius: 50%;
}
#s2-setup .gate-list li.is-pass .gate-tick {
  color: var(--bg);
  background: var(--green);
  border-color: var(--green);
  box-shadow: 0 0 8px rgb(var(--smile-green-rgb) / 0.5);
}
#s2-setup .gate-list li.is-warn .gate-tick {
  color: var(--bg);
  background: var(--amber);
  border-color: var(--amber);
}
#s2-setup .gate-list li.is-fail .gate-tick {
  color: #fff;
  background: var(--red);
  border-color: var(--red);
}
#s2-setup .gate-list li.is-pass {
  color: #fff;
}
#s2-setup .tips {
  margin: 0 0 12px;
  font-size: 14px;
  line-height: 1.4;
}
#s2-setup .fa-card--tips .field {
  display: block;
  margin: 0 0 6px;
  font-size: 12px;
}
#s2-setup .fa-begin {
  flex: 0 0 auto;
  width: 100%;
  min-height: 56px;
  font-size: 17px;
}

/* S2: camera box + one-line action under it. The box is the size container,
   so the stage keeps its oval-safe sizing and the hint never pushes the
   screen into scrolling. */
#s2-setup .fa-stage-wrap {
  container-type: normal;
  grid-template-rows: minmax(0, 1fr) auto;
  place-items: stretch;
  gap: 10px;
}
#s2-setup .fa-stage-box {
  container-type: size;
  min-width: 0;
  min-height: 0;
  display: grid;
  place-items: center;
}
#s2-setup .fa-setup-hint {
  box-sizing: border-box;
  min-height: 52px;
  margin: 0;
  padding: var(--smile-sp-12) var(--smile-sp-16);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--smile-sp-12);
  border: 1px solid rgb(var(--smile-amber-rgb) / 0.5);
  border-radius: var(--smile-radius);
  background: rgb(var(--smile-amber-rgb) / 0.08);
  color: var(--smile-text);
  font-size: var(--smile-fs-20);
  line-height: 1.25;
  text-align: center;
}
#s2-setup .fa-setup-hint::before {
  content: '';
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--smile-amber);
  box-shadow: 0 0 8px var(--smile-amber);
}
/* All checks pass: keep the row's height so nothing moves. */
#s2-setup .fa-setup-hint.is-empty {
  visibility: hidden;
}

/* S2 operator menu (three-dot button, top-right of the Tips card). */
/* Only the button is pinned top-right; the opened panel sits in the card's
   flow under the title (the card clips anything positioned outside it). */
#s2-setup .fa-opmenu__btn {
  position: absolute;
  top: 8px;
  right: 10px;
  z-index: 5;
  list-style: none;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  color: var(--smile-muted);
  cursor: pointer;
}
#s2-setup .fa-opmenu__btn::-webkit-details-marker {
  display: none;
}
#s2-setup .fa-opmenu__btn svg {
  width: 22px;
  height: 22px;
  fill: currentColor;
}
#s2-setup .fa-opmenu[open] .fa-opmenu__btn,
#s2-setup .fa-opmenu__btn:hover {
  color: var(--smile-cyan);
  background: rgb(var(--smile-cyan-rgb) / 0.08);
}
#s2-setup .fa-opmenu__panel {
  margin: 0 0 12px;
  padding: var(--smile-sp-12);
  border: 1px solid var(--smile-line);
  border-radius: var(--smile-radius);
  background: var(--smile-surface-2);
}
#s2-setup .fa-opmenu__panel .field {
  display: block;
  margin: 0 0 8px;
  font-size: 12px;
}
#s2-setup .fa-opmenu__panel .select {
  width: 100%;
}

/* S3: test paused - large overlay on the camera stage naming the check and
   the action, then 3-2-1 before the protocol resumes (ui/test.js). */
#s3-test .fa-pause {
  position: absolute;
  inset: 0;
  z-index: 6;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--smile-sp-12);
  padding: var(--smile-sp-24);
  background: rgb(var(--smile-bg-rgb) / 0.8);
  backdrop-filter: blur(4px);
  text-align: center;
}
#s3-test .fa-pause[hidden] {
  display: none;
}
#s3-test .fa-pause p {
  margin: 0;
}
#s3-test .fa-pause__title {
  font-family: var(--smile-display);
  font-size: clamp(28px, 5.5cqh, 48px);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--smile-amber);
  text-shadow: 0 0 18px rgb(var(--smile-amber-rgb) / 0.45);
}
#s3-test .fa-pause__action {
  max-width: 22em;
  font-size: clamp(22px, 3.8cqh, 34px);
  font-weight: 600;
  line-height: 1.25;
  color: var(--smile-text);
}
#s3-test .fa-pause__count {
  display: none;
  font-family: var(--smile-display);
  font-size: clamp(72px, 16cqh, 140px);
  line-height: 1;
  color: var(--smile-cyan);
  text-shadow: 0 0 24px rgb(var(--smile-cyan-rgb) / 0.6);
}
#s3-test .fa-pause[data-mode='countdown'] .fa-pause__count {
  display: block;
}
#s3-test .fa-pause[data-mode='countdown'] .fa-pause__title {
  color: var(--smile-cyan);
  text-shadow: 0 0 18px rgb(var(--smile-cyan-rgb) / 0.45);
}

/* S4: SMILE-FAI with its scale, the healthy range on the ring and one line
   explaining the score. */
/* Box = the 150 px SVG, so the label is centred on the ring and no empty
   band sits under it. */
#s4-public .score-ring {
  width: 150px;
  height: 150px;
}
#s4-public .score-ring__healthy {
  fill: none;
  stroke: var(--smile-green);
  stroke-width: 3;
  opacity: 0.9;
}
#s4-public .score-ring__mark {
  stroke: var(--smile-text);
  stroke-width: 1.5;
  opacity: 0.7;
}
#s4-public .score-ring__score {
  display: flex;
  align-items: baseline;
  gap: 4px;
}
#s4-public .score-ring__scale {
  font-family: var(--smile-display);
  font-size: 14px;
  color: var(--smile-muted);
}
/* One line, tucked under the ring (the card is already tight on short
   screens), so it adds as little height as possible. */
#s4-public .score-ring__note {
  margin: calc(-1 * var(--s5, 24px) + 2px) 0 0;
  color: var(--smile-muted);
  font-size: 14px;
  line-height: 1.3;
  text-align: center;
}
#s4-public .score-ring__range {
  color: var(--smile-green);
}
#s4-public .score-ring__range:not(:empty)::before {
  content: ' · ';
  color: var(--smile-muted);
}

/* S1: what the skipped Start screen set, with a way back to it. */
#s1-consent .fc-start-line {
  display: flex;
  align-items: center;
  gap: var(--smile-sp-12);
  margin: 0 0 var(--smile-sp-12);
  color: var(--smile-muted);
  font-size: 14px;
}
#smilefa-app #s1-consent .fc-start-line .host-change {
  min-height: 44px;
}
/* Short landscape screens (e.g. iPad with Safari toolbar) */
@media (max-height: 760px) {
  #s3-test .phase-list li {
    padding-top: 3px;
    padding-bottom: 3px;
  }
  :is(#s2-setup, #s3-test) .fa-card {
    padding: 12px 14px;
  }
  :is(#s2-setup, #s3-test) .fa-card__title {
    margin-bottom: 8px;
  }
  :is(#s2-setup, #s3-test) .fa-hud {
    padding: 44px 22px 20px;
  }
}

/* ======================================================================
 * S1 Consent — one screen, no scrolling
 * ==================================================================== */
/* Shared header on top; the consent cards fill the rest. */
#s1-consent.fa-consent {
  flex: 1 1 auto;
  width: 100%;
  height: auto;
  max-height: 100%;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr);
  grid-template-rows: minmax(0, 1fr);
  gap: 14px 18px;
  align-content: stretch;
  max-width: 1240px;
  margin: 0 auto;
}

/* Header strip (matches Intake top bar) */
#s1-consent .fc-head {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 4px 2px 12px;
  border-bottom: 1px solid var(--line);
  position: relative;
}
#s1-consent .fc-head::after {
  content: '';
  position: absolute;
  left: 0;
  bottom: -1px;
  width: 120px;
  height: 2px;
  background: var(--cyan);
  box-shadow: 0 0 10px var(--cyan);
}
#s1-consent .fc-brand {
  display: flex;
  align-items: baseline;
  gap: 12px;
}
#s1-consent .fc-brand__mark {
  font-family: var(--font-display);
  font-weight: 900;
  font-size: 20px;
  letter-spacing: 0.18em;
  color: var(--cyan);
  text-shadow: 0 0 14px rgb(var(--smile-cyan-rgb) / 0.35);
}
#s1-consent .fc-brand__sub {
  font-family: var(--font-display);
  font-size: 10px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--text-mute);
}
#s1-consent .fc-steps {
  display: flex;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
#s1-consent .fc-steps li {
  font-family: var(--font-display);
  font-size: 10px;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--text-mute);
  padding: 6px 11px;
  border: 1px solid var(--line);
  border-radius: 999px;
  white-space: nowrap;
}
#s1-consent .fc-steps li span {
  color: var(--cyan);
  margin-right: 3px;
}
#s1-consent .fc-steps li i {
  font-style: normal;
}
#s1-consent .fc-steps li.on {
  color: var(--bg);
  background: var(--cyan);
  border-color: var(--cyan);
  box-shadow: 0 0 12px rgb(var(--smile-cyan-rgb) / 0.35);
}
#s1-consent .fc-steps li.on span {
  color: var(--bg);
}

/* Cards */
#s1-consent .fc-card {
  position: relative;
  min-width: 0;
  min-height: 0;
  margin: 0;
  padding: 18px 22px 20px;
  display: flex;
  flex-direction: column;
  transition:
    border-color 0.3s,
    box-shadow 0.3s;
}
#s1-consent .fc-card--consent:has(#m12-consent:checked) {
  border-color: rgb(var(--smile-cyan-rgb) / 0.55);
  box-shadow: inset 0 0 30px rgb(var(--smile-cyan-rgb) / 0.08);
}
#s1-consent .fc-title {
  float: left;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0;
  margin: 0 0 14px;
  font-family: var(--font-display);
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--text);
  text-shadow: none;
}
#s1-consent .fc-title + * {
  clear: both;
}
#s1-consent .fc-title > span {
  color: var(--orange);
  text-shadow: 0 0 8px rgb(var(--smile-orange-rgb) / 0.5);
}
#s1-consent .fc-title i {
  font-style: normal;
}
#s1-consent .fc-badge {
  margin-left: auto;
  width: 26px;
  height: 26px;
  display: grid;
  place-items: center;
  border: 1px solid rgb(var(--smile-green-rgb) / 0.5);
  border-radius: 50%;
  background: rgb(var(--smile-green-rgb) / 0.1);
  box-shadow: 0 0 10px rgb(var(--smile-green-rgb) / 0.25);
}
#s1-consent .fc-badge svg {
  width: 14px;
  height: 14px;
  fill: none;
  stroke: var(--green);
  stroke-width: 2.4;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* Privacy note */
#s1-consent .fc-privacy {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin: 0 0 16px;
  padding: 12px 14px;
  font-size: 15px;
  line-height: 1.45;
  color: var(--text-dim);
  background: rgb(var(--smile-cyan-rgb) / 0.04);
  border: 1px dashed var(--line);
  border-radius: 8px;
}
#s1-consent .fc-privacy__icon svg {
  width: 24px;
  height: 24px;
  fill: none;
  stroke: var(--cyan);
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
  filter: drop-shadow(0 0 4px rgb(var(--smile-cyan-rgb) / 0.5));
}

/* Consent tiles */
#s1-consent .fc-tile {
  position: relative;
  flex: 1 1 auto;
  max-height: 100px;
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 72px;
  margin: 0 0 10px;
  padding: 12px 16px;
  font-size: 16px;
  line-height: 1.35;
  color: var(--text);
  background: var(--panel-2);
  border: 1px solid var(--line);
  border-left: 3px solid rgb(var(--smile-orange-rgb) / 0.7);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.18s;
}
#s1-consent .fc-tile input {
  position: absolute;
  opacity: 0;
  width: 1px;
  height: 1px;
  pointer-events: none;
}
#s1-consent .fc-tick {
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  border: 2px solid rgb(var(--smile-cyan-rgb) / 0.5);
  border-radius: 6px;
  transition: all 0.18s;
}
#s1-consent .fc-tick svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: var(--bg);
  stroke-width: 2.6;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0;
}
#s1-consent .fc-tile__text {
  flex: 1;
}
#s1-consent .fc-tag {
  flex-shrink: 0;
  font-family: var(--font-display);
  font-size: 9px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--text-mute);
  padding: 4px 8px;
  border: 1px solid var(--line);
  border-radius: 4px;
}
#s1-consent .fc-tile:hover {
  border-color: rgb(var(--smile-cyan-rgb) / 0.45);
}
#s1-consent .fc-tile:has(input:checked) {
  background: rgb(var(--smile-cyan-rgb) / 0.09);
  border-color: rgb(var(--smile-cyan-rgb) / 0.55);
  border-left-color: var(--cyan);
}
#s1-consent .fc-tile:has(input:checked) .fc-tick {
  background: var(--cyan);
  border-color: var(--cyan);
  box-shadow: 0 0 12px rgb(var(--smile-cyan-rgb) / 0.6);
}
#s1-consent .fc-tile:has(input:checked) .fc-tick svg {
  opacity: 1;
}
#s1-consent .fc-tile:has(input:checked) .fc-tag {
  color: var(--cyan);
  border-color: rgb(var(--smile-cyan-rgb) / 0.5);
}
#s1-consent .fc-tile:has(input:focus-visible) {
  outline: 2px solid var(--orange);
  outline-offset: 2px;
}

/* 995 banner (only when "sudden, now") */
#s1-consent .fc-emergency {
  margin: 0 0 10px;
  padding: 10px 14px;
  border-left: 4px solid var(--red);
}
#s1-consent .fc-emergency p {
  margin: 2px 0 0;
  font-size: 14px;
}

/* Continue */
#s1-consent .fc-go {
  margin-top: auto;
  padding-top: 14px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 16px;
  border-top: 1px solid var(--line-soft);
}
#s1-consent .fc-go__status {
  margin: 0;
  display: flex;
}
#s1-consent .fc-go__status svg {
  width: 26px;
  height: 26px;
  fill: none;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
#s1-consent .fc-wait svg {
  stroke: var(--text-mute);
}
#s1-consent .fc-ready {
  display: none;
}
#s1-consent .fc-ready svg {
  stroke: var(--green);
  stroke-width: 2.6;
  filter: drop-shadow(0 0 6px rgb(var(--smile-green-rgb) / 0.6));
}
#s1-consent:has(#btn-to-setup:not(:disabled)) .fc-wait {
  display: none;
}
#s1-consent:has(#btn-to-setup:not(:disabled)) .fc-ready {
  display: inline-flex;
}
#s1-consent .fc-btn {
  flex-shrink: 0;
  white-space: nowrap;
  min-width: 200px;
  min-height: 54px;
  padding: 0 32px;
}

/* Details card */
#s1-consent .fc-grid {
  flex: 1;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 150px;
  gap: 12px 14px;
  align-content: start;
}
#s1-consent .fc-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
#s1-consent .fc-field--full {
  grid-column: 1 / -1;
}
#s1-consent .fc-label {
  padding: 0;
  margin: 0;
  font-family: var(--font-display);
  font-size: 10px;
  font-weight: 400;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--text-mute);
}
#s1-consent .fc-label i {
  font-style: normal;
}
#s1-consent .fc-opt {
  font-style: normal;
  margin-left: 6px;
  letter-spacing: 0.08em;
  text-transform: none;
  font-family: var(--font);
  color: var(--text-mute);
  opacity: 0.8;
}
#s1-consent .fc-input {
  width: 100%;
  box-sizing: border-box;
  min-height: 46px;
  margin: 0;
  padding: 0 14px;
  font-size: 16px;
  color: var(--text);
  background: var(--panel-2);
  border: 1px solid var(--line);
  border-bottom: 2px solid rgb(var(--smile-cyan-rgb) / 0.35);
  border-radius: 6px;
}
#s1-consent .fc-input:focus {
  border-color: var(--cyan);
  box-shadow: 0 0 0 3px rgb(var(--smile-cyan-rgb) / 0.15);
  outline: none;
}
#s1-consent input[type='number'].fc-input {
  -moz-appearance: textfield;
  appearance: textfield;
}
#s1-consent input[type='number'].fc-input::-webkit-inner-spin-button,
#s1-consent input[type='number'].fc-input::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
#s1-consent .fc-select {
  appearance: none;
  padding-right: 36px;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%2300e5ff'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 14px center;
}
#s1-consent .fc-select:has(option[value='sudden_now']:checked) {
  border-color: var(--red);
  box-shadow: 0 0 0 3px rgb(var(--smile-red-rgb) / 0.2);
}

/* Segmented gender + confounder chips share the hidden-input pattern */
#s1-consent .fc-seg,
#s1-consent .fc-chips {
  display: grid;
  gap: 6px;
}
#s1-consent .fc-seg {
  grid-template-columns: repeat(3, 1fr);
}
#s1-consent .fc-chips {
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
}
#s1-consent .fc-seg label,
#s1-consent .fc-chips label {
  position: relative;
  display: block;
  margin: 0;
  cursor: pointer;
}
#s1-consent .fc-seg input,
#s1-consent .fc-chips input {
  position: absolute;
  inset: 0;
  opacity: 0;
  margin: 0;
  cursor: pointer;
}
#s1-consent .fc-seg span,
#s1-consent .fc-chips span {
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  min-height: 44px;
  padding: 4px 8px;
  font-size: 14px;
  line-height: 1.2;
  color: var(--text-dim);
  background: var(--panel-2);
  border: 1px solid var(--line);
  border-radius: 6px;
  transition: all 0.15s;
}
#s1-consent .fc-chips span {
  min-height: 40px;
  font-size: 13px;
}
#s1-consent .fc-seg input:checked + span {
  color: var(--bg);
  font-weight: 700;
  background: var(--cyan);
  border-color: var(--cyan);
  box-shadow: 0 0 14px rgb(var(--smile-cyan-rgb) / 0.35);
}
#s1-consent .fc-chips input:checked + span {
  color: #fff;
  background: rgb(var(--smile-orange-rgb) / 0.16);
  border-color: var(--orange);
  box-shadow: inset 0 0 0 1px rgb(var(--smile-orange-rgb) / 0.4);
}
#s1-consent .fc-seg input:focus-visible + span,
#s1-consent .fc-chips input:focus-visible + span {
  outline: 2px solid var(--orange);
  outline-offset: 2px;
}

/* Short landscape screens */
@media (max-height: 760px) {
  #s1-consent.fa-consent {
    gap: 10px 14px;
  }
  #s1-consent .fc-head {
    padding-bottom: 8px;
  }
  #s1-consent .fc-card {
    padding: 14px 18px 16px;
  }
  #s1-consent .fc-title {
    margin-bottom: 10px;
  }
  #s1-consent .fc-privacy {
    margin-bottom: 12px;
    padding: 10px 12px;
    font-size: 14px;
  }
  #s1-consent .fc-tile {
    min-height: 62px;
  }
  #s1-consent .fc-grid {
    gap: 9px 12px;
  }
  #s1-consent .fc-input,
  #s1-consent .fc-seg span {
    min-height: 44px;
  }
  #s1-consent .fc-chips span {
    min-height: 38px;
  }
}

/* Tall screens (iPad Pro 13"): a little more presence */
@media (min-height: 950px) {
  #s1-consent .fc-tile {
    min-height: 88px;
    font-size: 18px;
  }
  #s1-consent .fc-privacy {
    font-size: 16px;
  }
  #s1-consent .fc-input,
  #s1-consent .fc-seg span {
    min-height: 54px;
    font-size: 17px;
  }
  #s1-consent .fc-chips span {
    min-height: 48px;
    font-size: 15px;
  }
  #s1-consent .fc-grid {
    gap: 16px 16px;
  }
}

/* Portrait / small-screen guard (mirrors the rule in smilefa's app.css). */
@media (orientation: portrait), (max-width: 833px) {
  #smilefa-app {
    display: none;
  }
}
</style>
