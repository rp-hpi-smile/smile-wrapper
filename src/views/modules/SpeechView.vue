<template>
  <div class="speech-shell">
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
import { setParticipant } from '@/modules/speech/src/app/state.js'
import { useSessionStore } from '@/stores/session.js'
import { ageFromStore, toSpeechSex, safeParticipantId } from '@/utils/participant.js'

// Releases every capture stream this view opened (here: the mic), including
// one that resolves after navigating away mid-permission-prompt.
useCameraGuard()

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
  await mountSpeech(mainRef.value, liveRef.value)
})

onUnmounted(() => {
  destroySpeech()
})
</script>

<style>
.speech-shell {
  display: flex;
  flex-direction: column;
  min-width: 834px;
}

/* Emergency banner sits in normal flow; keep z-index just below sticky topbar */
.speech-shell .emergency {
  position: relative;
  z-index: 39;
}

/* Prefixed so it still beats app.css, which is attached after this block. */
.speech-shell .topbar-in {
  margin-top: -2rem;
}
</style>
