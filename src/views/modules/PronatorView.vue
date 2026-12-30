<template>
  <!-- Mount point for the pronator React app -->
  <!-- .smile-module-pronator: root that the app's stylesheets are scoped to -->
  <div ref="mount" id="pronator-app" class="smile-module-pronator"></div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { useCameraGuard } from '@/composables/useCameraGuard'
import { useSessionStore } from '@/stores/session.js'
import { ageFromStore, toPronatorGender } from '@/utils/participant.js'
// Stops the camera if the React app left a stream running.
useCameraGuard()

const mount = ref(null)
const sessionStore = useSessionStore()

let unmountApp = null
let disposed = false

onMounted(async () => {
  const { init } = await import('@/modules/pronator/src/main.tsx')
  // User may have navigated away while the module was loading.
  if (disposed || !mount.value) return
  // Pre-fill the participant form from the intake saved in the session store.
  // Undefined values are left blank for the participant to complete.
  // The participant ID is shown read-only; the recorded name stays full_name.
  unmountApp = init(mount.value, {
    participantId: sessionStore.participant_id || undefined,
    name: sessionStore.full_name || undefined,
    gender: toPronatorGender(sessionStore.sex),
    age: ageFromStore(sessionStore.age),
  })
})

// Unmount the React root so its cleanups release the camera and CV worker.
// Without this the old app stays alive (and may keep holding the camera).
onBeforeUnmount(() => {
  disposed = true
  unmountApp?.()
  unmountApp = null
})
</script>

<style>
/*
 * Pull the pronator app edge-to-edge inside the hub content pane,
 * matching the approach used by PlrView and SmileFaView.
 *
 * The inner React app uses min-height: 100vh on several elements which
 * blows out the scroll container when embedded. We neutralise those here
 * and let the Hub's .content pane own the scroll.
 */
#pronator-app {
  margin: -2rem;
  /* 1024 px iPad with the full 200 px menu leaves 824 px. */
  min-width: 800px;
  /*
   * Fill the pane in the app's dark colour (--color-bg-primary) from the first
   * frame. The app's own stylesheet is only attached once the React chunk has
   * loaded, so without this the white host body shows while it loads.
   */
  min-height: var(--smile-safe-h, 100vh);
  background-color: var(--smile-bg);
}

/* Participant ID from Intake: read-only. */
#pronator-app #participant-name[readonly] {
  color: var(--smile-cyan);
  border-style: dashed;
  cursor: default;
}

/* React root: fill the wrapper, don't expand to 100vh */
#pronator-app #root {
  min-height: unset;
  align-items: flex-start;
}

/* App shell: allow content to grow naturally, not clip with overflow:hidden */
#pronator-app .app {
  min-height: unset;
  overflow: visible;
}

/* Portrait container: remove the 100vh lock */
#pronator-app .app__portrait-container {
  min-height: unset;
}

/* Compatibility gate: same fix */
#pronator-app .compatibility-gate {
  min-height: unset;
}

/*
 * One-screen layout for the combined Start (details + declaration) and
 * Setup (camera + instructions) screens, and the live camera screens
 * (.pd-live: position check, calibration, assessment). Everything fits the
 * iPad landscape viewport — no page scrolling. Other screens (results,
 * failure) keep the natural-height layout above.
 */
#pronator-app:has(.pd-start, .pd-setup, .pd-live) {
  height: var(--smile-safe-h, 100vh);
  overflow: hidden;
}
#pronator-app:has(.pd-start, .pd-setup, .pd-live) .app,
#pronator-app:has(.pd-start, .pd-setup, .pd-live) .compatibility-gate {
  height: 100%;
}
#pronator-app:has(.pd-start, .pd-setup, .pd-live) .app__portrait-container {
  height: 100%;
  padding: 16px 22px 18px;
  justify-content: stretch;
}
#pronator-app:has(.pd-start, .pd-setup, .pd-live) .app__screen {
  flex: 1;
  min-height: 0;
  padding: 0;
  gap: 0;
  flex-direction: column;
  flex-wrap: nowrap;
  align-items: stretch;
  justify-content: stretch;
}
@media (max-height: 760px) {
  #pronator-app:has(.pd-start, .pd-setup, .pd-live) .app__portrait-container {
    padding: 12px 20px 14px;
  }
}
</style>
