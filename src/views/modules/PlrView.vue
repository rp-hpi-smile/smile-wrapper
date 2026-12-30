<template>
  <!-- .smile-module-plr: root that PLR's stylesheet is scoped to -->
  <div ref="mount" id="plr-app" class="plr-app smile-module-plr"></div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, onUnmounted } from 'vue'
// Loaded as text and attached only while this view is mounted, so PLR's global
// rules (html/body, body::before grid, video, h1/p, inputs) don't leak.
import plrCss from '@/modules/plr/styles.css?inline'
import { attachViewStyles } from '@/utils/viewStyles.js'
import { useCameraGuard } from '@/composables/useCameraGuard'
import { useSessionStore } from '@/stores/session.js'
import { ageFromStore, toPlrGender } from '@/utils/participant.js'
import { registerModuleReset } from '@/utils/newParticipant.js'
// Stops the rear camera (and torch) if the module left a stream running.
useCameraGuard()

// Attach during setup so the styles are present for the first render.
const detachStyles = attachViewStyles([plrCss], 'plr')
onUnmounted(detachStyles)

const mount = ref(null)
const sessionStore = useSessionStore()

let plr = null
let disposed = false

onMounted(async () => {
  plr = await import('@/modules/plr/app/main.js')
  // The module keeps subject details and measurements in a singleton that outlives
  // this view; register how to clear them for a new participant.
  registerModuleReset('plr', plr.resetSession)
  // User may have navigated away while the module was loading.
  if (disposed || !mount.value) return
  // Pre-fill the subject details from the intake saved in the session store.
  // Undefined values are left blank for the operator to complete.
  // The participant ID is shown read-only; the recorded name stays full_name.
  plr.init(mount.value, {
    participantId: sessionStore.participant_id || undefined,
    name: sessionStore.full_name || undefined,
    age: ageFromStore(sessionStore.age),
    gender: toPlrGender(sessionStore.sex),
  })
})

onBeforeUnmount(() => {
  // Stop the protocol loop, tracker, torch and camera, and drop listeners.
  disposed = true
  plr?.destroy()
})
</script>

<style>
/*
 * Let the PLR app fill the full content pane, mirroring the smilefa approach.
 * The hub .content has `flex: 1; padding: 2rem` — negative margins pull the
 * PLR container out to the padding edges.
 */
#plr-app {
  margin: -2rem;
  /* 1024 px iPad with the full 200 px menu leaves 824 px. */
  min-width: 800px;
  /* Visible viewport inside the hub (browser bars and safe areas excluded). */
  min-height: var(--smile-safe-h, 100vh);
}

/* Device check (no LED control): one centred card. */
#plr-app .device-card {
  max-width: 560px;
  margin: var(--smile-sp-32, 32px) auto;
}
#plr-app .device-card h2 {
  font-size: var(--smile-fs-20, 20px);
}
#plr-app .device-card > p:not(.status-line) {
  margin-bottom: var(--smile-sp-16, 16px);
}
#plr-app .device-card .status-line {
  padding: 8px 0 0;
}
#plr-app .device-card .status-line:empty {
  display: none;
}

/* Subject details from Intake: read-only chip + "Change". */
#plr-app .subject-summary {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 12px 16px;
}
#plr-app .subject-summary__label {
  color: var(--smile-muted);
  font-size: var(--smile-fs-14, 14px);
}
#plr-app .subject-summary .smile-chip {
  flex: 0 1 auto;
  min-width: 0;
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
}
#plr-app .subject-summary .host-change {
  margin-left: auto;
  min-height: 44px;
  padding: 0 4px;
  border: 0;
  background: none;
  color: var(--smile-cyan);
  font: inherit;
  font-size: 0.85rem;
  text-decoration: underline;
  cursor: pointer;
}

/* Participant ID from Intake: read-only. */
#plr-app input.host-locked {
  color: var(--smile-cyan);
  border-style: dashed;
  cursor: default;
}
</style>
