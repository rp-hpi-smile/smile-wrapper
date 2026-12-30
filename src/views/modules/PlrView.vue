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

/* Eye capture: exactly the content height; the video takes what is left. */
#plr-app #screen-capture.active {
  height: var(--smile-safe-h, 100vh);
  min-height: 0;
}
#plr-app #screen-capture .stage {
  flex: 1 1 auto;
  min-height: 0;
}
/* One large status line above the video: the single next action. */
#plr-app .next-action {
  flex: none;
  padding: 10px 16px;
  font-family: var(--smile-display);
  font-size: var(--smile-fs-20, 20px);
  font-weight: 700;
  line-height: 1.25;
  letter-spacing: 0.04em;
  text-align: center;
  color: var(--smile-cyan);
  text-shadow: 0 0 8px rgb(var(--smile-cyan-rgb) / 0.5);
}
#plr-app #screen-capture .ready-indicator {
  bottom: 12px;
}
/* Check chips: small row below the video. */
#plr-app #screen-capture .gate-list {
  position: static;
  flex: none;
  flex-direction: row;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  padding: 8px 16px 0;
}
#plr-app #screen-capture .gate-list .g {
  padding: 3px 8px;
  font-size: 12px;
}
/* Stop (and Capture now) below the video, full width. */
#plr-app #screen-capture .capture-controls {
  position: static;
  flex: none;
  display: flex;
  gap: 10px;
  padding: 8px 16px;
  background: none;
}
#plr-app #screen-capture .capture-controls .btn + .btn {
  margin-top: 0;
}
#plr-app #screen-capture .disclaimer,
#plr-app #screen-capture .smile-notice {
  flex: none;
  margin-top: 0;
}
#plr-app #screen-capture .status-line:empty {
  display: none;
}

/* Demo results: one summary card, details behind a toggle. */
#plr-app .demo-card {
  max-width: 640px;
  margin: var(--smile-sp-24, 24px) auto var(--smile-sp-12, 12px);
}
#plr-app .demo-card h2 {
  font-size: var(--smile-fs-20, 20px);
}
#plr-app .demo-card > p {
  margin-bottom: var(--smile-sp-16, 16px);
}
/* Button rows: the first button lined up with the rest. */
#plr-app .row > .btn + .btn {
  margin-top: 0;
}

/* Intro on shorter landscape iPads: tighter spacing so it fits without scroll. */
@media (orientation: landscape) and (max-height: 830px) {
  #plr-app #screen-intro .card {
    margin-top: 8px;
    margin-bottom: 8px;
    padding-top: 10px;
    padding-bottom: 10px;
  }
  #plr-app #screen-intro .card h2 {
    margin: 4px 0 6px;
  }
  #plr-app #screen-intro .card p {
    margin: 4px 0;
  }
  #plr-app #screen-intro .pad {
    padding-top: 4px;
    padding-bottom: 4px;
  }
  #plr-app #screen-intro .field {
    padding: 5px 0;
  }
  #plr-app #screen-intro .subject-summary {
    margin-top: 8px;
    margin-bottom: 4px;
  }
}
@media (orientation: landscape) and (max-height: 760px) {
  #plr-app #screen-intro .card {
    margin-top: 6px;
    margin-bottom: 6px;
    padding-top: 8px;
    padding-bottom: 8px;
  }
  #plr-app #screen-intro .btn + .btn {
    margin-top: 6px;
  }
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
