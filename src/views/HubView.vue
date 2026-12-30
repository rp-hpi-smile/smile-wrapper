<template>
  <div class="layout">
    <nav class="sidebar" :class="{ collapsed }">
      <div class="sidebar-header">
        <button
          v-if="!collapsed"
          type="button"
          class="brand"
          title="Back to start (new participant)"
          @click="onNewParticipant"
        >
          SMILE
        </button>
        <button
          type="button"
          class="menu-toggle"
          :aria-label="collapsed ? 'Open menu' : 'Fold menu'"
          :aria-expanded="String(!collapsed)"
          @click="collapsed = !collapsed"
        >
          <SmileIcon name="menu" />
        </button>
      </div>
      <!-- Progress rail: one node per module on a vertical line; a tick marks a
           completed module (green = sent to Google Sheets, grey = nothing sent);
           a grey dash marks a skipped module. -->
      <ol class="nav-list" aria-label="Modules">
        <li
          v-for="item in items"
          :key="item.route"
          :class="{ 'is-done': statusOf(item) !== 'idle' }"
        >
          <router-link :to="item.route" class="nav-link">
            <span class="node" :class="statusOf(item)">
              <span
                v-if="statusOf(item) !== 'idle'"
                class="status"
                :class="statusOf(item)"
                role="img"
                :title="statusText(item)"
                :aria-label="statusText(item)"
                ><SmileIcon :name="statusOf(item) === 'skipped' ? 'minus' : 'tick'"
              /></span>
            </span>
            <SmileIcon class="icon" :name="item.icon" />
            <span v-if="!collapsed" class="label">{{ item.title }}</span>
          </router-link>
        </li>
      </ol>
      <div
        v-if="!collapsed && sessionStore.participant_id"
        class="session-tag"
        title="Set in Intake"
      >
        <span class="session-tag-code">{{ sessionStore.participant_id }}</span>
        <span class="session-tag-lang">{{ languageLabel(sessionStore.language) }}</span>
      </div>
    </nav>

    <main class="content">
      <router-view />
    </main>

    <div
      v-if="showPlacement"
      class="placement-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="placement-title"
    >
      <section class="placement-card smile-card">
        <h2 id="placement-title">Set up the iPad</h2>
        <p>
          Place the iPad on a stand at chest height, 1.5-2 m from the participant, with a plain wall
          behind. Nothing in front of the participant. Stand beside the iPad, out of the camera
          view.
        </p>
        <div class="placement-actions">
          <button
            type="button"
            class="btn-ghost smile-btn smile-btn--secondary"
            @click="dismissPlacement(true)"
          >
            Don't show again
          </button>
          <button
            type="button"
            class="btn-primary smile-btn smile-btn--primary"
            @click="dismissPlacement(false)"
          >
            Got it
          </button>
        </div>
      </section>
    </div>

    <div v-if="allCompleted" class="summary-overlay" :class="{ collapsed }">
      <button
        type="button"
        class="btn-summary smile-btn smile-btn--primary"
        @click="router.push({ name: 'summary' })"
      >
        Summary
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useSessionStore } from '@/stores/session.js'
import { startNewParticipant } from '@/utils/newParticipant.js'
import { smileConfirm, NEW_PARTICIPANT_CONFIRM } from '@/styles/smileComponents.js'
import SmileIcon from '@/components/smile/SmileIcon.vue'
import {
  languageLabel,
  phaseFromMessage,
  placementCardHidden,
  hidePlacementCard,
} from '@/utils/session.js'

const router = useRouter()
const route = useRoute()
const collapsed = ref(false)
const items = [
  { key: 'smilefa', icon: 'face', title: 'Face', route: '/hub/smilefa' },
  { key: 'speech', icon: 'speech', title: 'Speech', route: '/hub/speech' },
  { key: 'plr', icon: 'pupil', title: 'Pupil', route: '/hub/plr' },
  { key: 'pronator', icon: 'arm', title: 'Arm', route: '/hub/pronator' },
]

const sessionStore = useSessionStore()

// Modules post {type:'smile:phase', phase} from their own screen changes: fold the
// menu to the icon rail for camera / recording steps, open it again on results.
// 'setup' leaves it as it is, and the ☰ button still toggles it by hand.
function onPhaseMessage(event) {
  const phase = phaseFromMessage(event)
  if (phase === 'capture') collapsed.value = true
  else if (phase === 'result') collapsed.value = false
}
onMounted(() => window.addEventListener('message', onPhaseMessage))
onUnmounted(() => window.removeEventListener('message', onPhaseMessage))
// Opening another module starts with the menu open.
watch(
  () => route.name,
  () => {
    collapsed.value = false
  },
)

// iPad placement card: once per participant, before the first camera step
// (the hub opens on Face's start screen, which has no camera yet).
const showPlacement = ref(!sessionStore.placement_ack && !placementCardHidden())
function dismissPlacement(forever) {
  if (forever) hidePlacementCard()
  sessionStore.placement_ack = true
  showPlacement.value = false
}

// SMILE title: back to the intake form with a blank session and blank module
// data for the next participant.
async function onNewParticipant() {
  // Same confirm dialog as the report's New Participant.
  const ok = await smileConfirm({
    message: NEW_PARTICIPANT_CONFIRM,
    confirmLabel: 'Start new',
    cancelLabel: 'Cancel',
  })
  if (!ok) return
  await startNewParticipant(router, sessionStore)
}

const statusOf = (item) => sessionStore.moduleStatus[item.key]
const allCompleted = computed(() => items.every((item) => statusOf(item) !== 'idle'))
const statusText = (item) =>
  ({
    sent: `${item.title}: completed, sent to Google Sheets`,
    skipped: `${item.title}: skipped, not done`,
  })[statusOf(item)] ?? `${item.title}: completed, nothing sent`

// Modules report completion through this hook (window.__smileWrapper.onModuleStatus).
// It lives on the hub, which stays mounted while modules are swapped, so a status
// is never lost when the user navigates between modules.
window.__smileWrapper = {
  ...window.__smileWrapper,
  onModuleStatus: (name, status) => sessionStore.setModuleStatus(name, status),
  // "Next test" buttons inside modules: open the module after `name` in the nav order.
  onNextModule: (name) => {
    const next = items[items.findIndex((item) => item.key === name) + 1]
    if (next) router.push(next.route)
  },
  // "Restart From First" (end of the last module): back to the first module.
  onRestartFromFirst: () => router.push(items[0].route),
  // "Repeat test" inside a module: its previous result is discarded, so clear its badge.
  onModuleReset: (name) => sessionStore.setModuleStatus(name, 'idle'),
}
onUnmounted(() => {
  if (window.__smileWrapper) {
    delete window.__smileWrapper.onModuleStatus
    delete window.__smileWrapper.onNextModule
    delete window.__smileWrapper.onRestartFromFirst
    delete window.__smileWrapper.onModuleReset
  }
})
</script>

<style scoped>
/* Fill the visible viewport; safe-area insets (Home Screen app) become padding,
   so .content is exactly --smile-safe-h tall. */
.layout {
  display: flex;
  flex-direction: row;
  height: var(--smile-vh, 100vh);
  box-sizing: border-box;
  padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px)
    env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px);
  background: var(--smile-bg);
  overflow: hidden;
}

/* Own stacking layer and explicit type, so module overlays and inherited module
   styles (fixed grids, body fonts) never reach the side menu. */
.sidebar {
  position: relative;
  z-index: 2;
  isolation: isolate;
  flex: none;
  width: 200px;
  background: var(--smile-surface);
  border-right: 1px solid var(--smile-line);
  color: var(--smile-text);
  font-family: var(--smile-body);
  font-size: var(--smile-fs-16);
  line-height: 1.5;
  transition: width 0.3s;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.sidebar.collapsed {
  width: 64px;
}

.sidebar-header {
  height: 56px;
  box-sizing: border-box;
  padding: 0 10px 0 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--smile-line);
}
.sidebar.collapsed .sidebar-header {
  padding: 0;
  justify-content: center;
}

.sidebar-header .brand {
  padding: 0;
  border: 0;
  background: none;
  color: var(--smile-cyan);
  font-family: var(--smile-display);
  font-size: var(--smile-fs-20);
  font-weight: 900;
  letter-spacing: 0.18em;
  text-shadow: 0 0 14px rgb(var(--smile-cyan-rgb) / 0.35);
  cursor: pointer;
}
.sidebar-header .brand:hover {
  text-decoration: underline;
}

.menu-toggle {
  display: inline-grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 1px solid var(--smile-line);
  border-radius: var(--smile-radius);
  background: transparent;
  color: var(--smile-cyan);
  cursor: pointer;
}
.menu-toggle:hover {
  border-color: var(--smile-cyan);
}
.menu-toggle:focus-visible,
.nav-link:focus-visible {
  outline: 2px solid var(--smile-orange);
  outline-offset: 2px;
}

/* ---- Progress rail ---- */
.nav-list {
  position: relative;
  list-style: none;
  padding: var(--smile-sp-12) 0;
  margin: 0;
}
/* The rail line runs through the centre of the nodes. */
.nav-list::before {
  content: '';
  position: absolute;
  left: 31px;
  top: 40px;
  bottom: 40px;
  width: 2px;
  background: var(--smile-line);
}

.nav-link {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--smile-sp-12);
  min-height: 56px;
  padding: 0 var(--smile-sp-12) 0 20px;
  color: var(--smile-muted);
  text-decoration: none;
  transition:
    background 0.2s,
    color 0.2s;
}
.nav-link:hover {
  color: var(--smile-text);
  background: rgb(var(--smile-cyan-rgb) / 0.05);
}
/* Active module */
.nav-link.router-link-exact-active {
  color: var(--smile-cyan);
  background: rgb(var(--smile-cyan-rgb) / 0.08);
  box-shadow: inset 3px 0 0 var(--smile-cyan);
}

/* Node on the rail: empty ring until the module is completed. */
.node {
  position: relative;
  z-index: 1;
  flex: none;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border: 2px solid var(--smile-line);
  border-radius: 50%;
  background: var(--smile-surface);
  box-sizing: border-box;
}
.nav-link.router-link-exact-active .node {
  border-color: var(--smile-cyan);
  box-shadow: 0 0 8px rgb(var(--smile-cyan-rgb) / 0.5);
}
/* Completion tick: green = sent to Google Sheets, grey = done, nothing sent. */
.node.sent {
  border-color: var(--smile-green);
  background: var(--smile-green);
}
.node.done {
  border-color: var(--smile-muted);
  background: var(--smile-muted);
}
/* Skipped (not done): grey ring with a dash, no fill. */
.node.skipped {
  border-color: var(--smile-muted);
}
.status.skipped {
  color: var(--smile-muted);
}
.status {
  display: grid;
  place-items: center;
  color: var(--smile-bg);
}
.status :deep(.smile-icon) {
  width: 14px;
  height: 14px;
  stroke-width: 3;
}
.nav-link > .icon {
  flex: none;
}
.label {
  font-size: var(--smile-fs-16);
  white-space: nowrap;
}
/* Folded rail: module icons, with the completion tick as a small badge. */
.sidebar.collapsed .nav-list::before {
  display: none;
}
.sidebar.collapsed .nav-link {
  padding: 0;
  justify-content: center;
  gap: 0;
}
.sidebar.collapsed .node {
  position: absolute;
  top: 8px;
  right: 10px;
  width: 16px;
  height: 16px;
  border-width: 1px;
}
.sidebar.collapsed .node:not(.sent):not(.done):not(.skipped) {
  display: none;
}
.sidebar.collapsed .status :deep(.smile-icon) {
  width: 10px;
  height: 10px;
}

/* Participant ID + language from Intake, read-only. */
.session-tag {
  margin-top: auto;
  padding: var(--smile-sp-12) var(--smile-sp-16);
  display: flex;
  flex-direction: column;
  gap: 2px;
  border-top: 1px solid var(--smile-line);
  font-size: var(--smile-fs-12);
  color: var(--smile-muted);
}
.session-tag-code {
  color: var(--smile-cyan);
  overflow-wrap: anywhere;
}

/* One shared TRON grid behind every module (modules no longer paint <body>). */
.content {
  position: relative;
  z-index: 1;
  background-color: var(--smile-bg);
  background-image:
    linear-gradient(var(--smile-grid) 1px, transparent 1px),
    linear-gradient(90deg, var(--smile-grid) 1px, transparent 1px);
  background-size: 40px 40px;
  color: var(--smile-text);
  font-family: var(--smile-body);
  flex: 1;
  min-width: 0;
  min-height: 0; /* Allow flex child to shrink so overflow-y: auto can scroll */
  padding: 2rem;
  overflow-y: auto;
  scrollbar-width: none; /* Firefox */
}

.content::-webkit-scrollbar {
  display: none; /* Chrome, Safari, Edge */
}

/* Bottom bar shown once every module is completed; sits to the right of the sidebar. */
.summary-overlay {
  position: fixed;
  bottom: 0;
  left: calc(200px + env(safe-area-inset-left, 0px));
  right: 0;
  display: flex;
  justify-content: flex-end;
  padding: 0.75rem calc(2rem + env(safe-area-inset-right, 0px))
    calc(0.75rem + env(safe-area-inset-bottom, 0px)) 2rem;
  background: rgb(var(--smile-surface-rgb) / 0.95);
  border-top: 1px solid var(--smile-line);
  z-index: 900;
}

.summary-overlay.collapsed {
  left: calc(64px + env(safe-area-inset-left, 0px));
}

/* iPad placement card (TRON style, matches Intake) */
.placement-overlay {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: grid;
  place-items: center;
  padding: 2rem;
  background: rgb(var(--smile-bg-rgb) / 0.88);
}
/* Look: shared .smile-card. */
.placement-card {
  max-width: 640px;
  padding: var(--smile-sp-32);
  font-family: var(--smile-body);
}
.placement-card h2 {
  margin: 0 0 1rem;
  font-family: var(--smile-display);
  font-size: 1rem;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--smile-cyan);
}
.placement-card p {
  margin: 0 0 1.75rem;
  font-size: 1.15rem;
  line-height: 1.5;
}
.placement-actions {
  display: flex;
  justify-content: flex-end;
  gap: 1rem;
}
/* Buttons: shared .smile-btn--primary / --secondary. */

/* .btn-summary look: shared .smile-btn--primary */
.btn-summary {
  padding: 0 2.5rem;
}

@media (max-width: 768px) {
  .summary-overlay,
  .summary-overlay.collapsed {
    left: 0;
  }

  .sidebar {
    position: fixed;
    left: 0;
    top: 0;
    bottom: 0;
    z-index: 1000;
    transform: translateX(-100%);
  }

  .sidebar:not(.collapsed) {
    transform: translateX(0);
  }
}
</style>
