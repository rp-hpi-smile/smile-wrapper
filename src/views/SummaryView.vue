<template>
  <div v-if="!participant_id" class="summary-missing">
    No participant is registered. Register a participant before a report can be shown.
  </div>
  <!-- .smile-module-summary: root that the report's stylesheet is scoped to -->
  <div v-else class="smile-module-summary summary-root">
    <!-- Shared header (no step chips on the report); session details on the right. -->
    <SmileHeader module="Report" :steps="false">
      <div class="summary-session" data-testid="summary-session">
        <span class="summary-session__label">Participant ID</span>
        <span class="summary-session__code">{{ participant_id }}</span>
        <template v-if="language">
          <span class="summary-session__label">Language</span>
          <span>{{ languageLabel(language) }}</span>
        </template>
      </div>
    </SmileHeader>
    <div ref="mount" id="summary-app" class="summary-app"></div>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, onUnmounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useRouter } from 'vue-router'
// Loaded as text and attached only while this view is mounted, so the report's
// global rules don't leak into the rest of the app.
// css/print.css is not attached: it styles upstream's print.html, and its unscoped
// body rule (white background, near-black text) hides text on the dark dashboard.
// Fonts come from the shared tokens (src/styles/smile-tokens.css).
import appCss from '@/modules/summary/css/app.css?inline'
import { attachViewStyles } from '@/utils/viewStyles.js'
import { useSessionStore } from '@/stores/session.js'
import { startNewParticipant } from '@/utils/newParticipant.js'
import { languageLabel } from '@/utils/session.js'
import SmileHeader from '@/components/smile/SmileHeader.vue'

const sessionStore = useSessionStore()
const { participant_id, language } = storeToRefs(sessionStore)
const router = useRouter()

// Leaves for the intake form first so the report unmounts (and destroy() runs), then
// clears the session store and every module's own participant data.
const newParticipant = () => startNewParticipant(router, sessionStore)

// Attach during setup so the styles are present for the first render.
const detachStyles = attachViewStyles([appCss], 'summary')
onUnmounted(detachStyles)

const mount = ref(null)

let summary = null
let disposed = false

onMounted(async () => {
  // No participant: the template shows the message and the module is not loaded.
  if (!participant_id.value) return
  const mod = await import('@/modules/summary/app/main.js')
  // User may have navigated away while the module was loading.
  if (disposed || !mount.value) return
  summary = mod
  summary.init(mount.value, {
    participantId: participant_id.value,
    onNewParticipant: newParticipant,
  })
})

onBeforeUnmount(() => {
  disposed = true
  summary?.destroy()
})
</script>

<style scoped>
.summary-missing {
  padding: 1rem;
}

/* The report page fills the viewport (was the report's own body rule). No
   minimum width: it fits 1024-1366 px without sideways scroll. */
.summary-root {
  min-height: var(--smile-vh, 100vh);
}

/* Status-bar inset in the Home Screen app (the report is outside the hub).
   The header grows and wraps instead of cutting off the session details. */
.summary-root > .smile-header {
  height: auto;
  min-height: calc(56px + env(safe-area-inset-top, 0px));
  flex-wrap: wrap;
  row-gap: var(--smile-sp-8);
  padding-top: calc(var(--smile-sp-8) + env(safe-area-inset-top, 0px));
  padding-bottom: var(--smile-sp-8);
}

/* Report content: breathing room from the screen edges. */
.summary-app {
  padding: var(--smile-sp-12) var(--smile-sp-16) 0;
}
/* The report paints its own page background (it is outside the hub). */
.summary-root {
  background-color: var(--smile-bg);
  background-image:
    linear-gradient(var(--smile-grid) 1px, transparent 1px),
    linear-gradient(90deg, var(--smile-grid) 1px, transparent 1px);
  background-size: 40px 40px;
}

/* Session set-up from Intake, read-only (in the header). */
.summary-session {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  align-items: baseline;
  gap: 0.5rem 1rem;
  font-size: var(--smile-fs-14);
}
.summary-session__label {
  font-family: var(--smile-display);
  font-size: var(--smile-fs-12);
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--smile-muted);
}
.summary-session__code {
  margin-right: 1rem;
  color: var(--smile-cyan);
}
</style>
