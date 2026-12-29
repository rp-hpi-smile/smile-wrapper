<template>
  <div v-if="!participant_id" class="summary-missing">
    No participant is registered. Register a participant before a report can be shown.
  </div>
  <div v-else ref="mount" id="summary-app" class="summary-app"></div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, onUnmounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useRouter } from 'vue-router'
// Loaded as text and attached only while this view is mounted, so the report's
// global rules don't leak into the rest of the app.
// css/print.css is not attached: it styles upstream's print.html, and its unscoped
// body rule (white background, near-black text) hides text on the dark dashboard.
import appCss from '@/modules/summary/css/app.css?inline'
import { fontFacesCss } from '@/modules/summary/app/fontFaces.js'
import { attachViewStyles } from '@/utils/viewStyles.js'
import { useSessionStore } from '@/stores/session.js'
import { startNewParticipant } from '@/utils/newParticipant.js'

const sessionStore = useSessionStore()
const { participant_id } = storeToRefs(sessionStore)
const router = useRouter()

// Leaves for the intake form first so the report unmounts (and destroy() runs), then
// clears the session store and every module's own participant data.
const newParticipant = () => startNewParticipant(router, sessionStore)

// Attach during setup so the styles are present for the first render.
const detachStyles = attachViewStyles([appCss, fontFacesCss], 'summary')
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
</style>
