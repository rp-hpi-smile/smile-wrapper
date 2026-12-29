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
        <button @click="collapsed = !collapsed">☰</button>
      </div>
      <ul class="nav-list">
        <li v-for="item in items" :key="item.route">
          <router-link :to="item.route" class="nav-link">
            <span class="icon">{{ item.icon }}</span>
            <span v-if="!collapsed" class="label">{{ item.title }}</span>
            <span
              v-if="statusOf(item) !== 'idle'"
              class="status"
              :class="statusOf(item)"
              role="img"
              :title="statusText(item)"
              :aria-label="statusText(item)"
              >✓</span
            >
          </router-link>
        </li>
      </ul>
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
      <section class="placement-card">
        <h2 id="placement-title">Set up the iPad</h2>
        <p>
          Place the iPad on a stand at chest height, 1.5-2 m from the participant, with a plain wall
          behind. Nothing in front of the participant. Stand beside the iPad, out of the camera
          view.
        </p>
        <div class="placement-actions">
          <button type="button" class="btn-ghost" @click="dismissPlacement(true)">
            Don't show again
          </button>
          <button type="button" class="btn-primary" @click="dismissPlacement(false)">Got it</button>
        </div>
      </section>
    </div>

    <div v-if="allCompleted" class="summary-overlay" :class="{ collapsed }">
      <button type="button" class="btn-summary" @click="router.push({ name: 'summary' })">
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
  { key: 'smilefa', icon: '🙂', title: 'Face', route: '/hub/smilefa' },
  { key: 'speech', icon: '🗨️', title: 'Speech', route: '/hub/speech' },
  { key: 'plr', icon: '👁️', title: 'Pupil', route: '/hub/plr' },
  { key: 'pronator', icon: '💪', title: 'Arm', route: '/hub/pronator' },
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
  if (!window.confirm('Return to the start and clear this session for a new participant?')) return
  await startNewParticipant(router, sessionStore)
}

const statusOf = (item) => sessionStore.moduleStatus[item.key]
const allCompleted = computed(() => items.every((item) => statusOf(item) !== 'idle'))
const statusText = (item) =>
  statusOf(item) === 'sent'
    ? `${item.title}: completed, sent to Google Sheets`
    : `${item.title}: completed, nothing sent`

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
  background: #1e293b;
  color: #fff;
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

/* Participant ID + language from Intake, read-only. */
.session-tag {
  margin-top: auto;
  padding: 0.75rem 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
  font-size: 0.75rem;
  color: #94a3b8;
}
.session-tag-code {
  color: var(--smile-cyan);
  overflow-wrap: anywhere;
}

.sidebar-header {
  padding: 1rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.sidebar-header .brand {
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.sidebar-header .brand:hover {
  text-decoration: underline;
}

.nav-list {
  list-style: none;
  padding: 0;
  margin: 0;
}

.nav-list li + li::before {
  content: '';
  display: block;
  width: 16px;
  height: 24px;
  margin: 8px 16px;
  pointer-events: none;
  background: currentColor;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 24'%3E%3Cpath d='M8 0v20M2 16l6 6 6-6' stroke='currentColor' stroke-width='2' fill='none'/%3E%3C/svg%3E")
    center / contain no-repeat;
  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 24'%3E%3Cpath d='M8 0v20M2 16l6 6 6-6' stroke='currentColor' stroke-width='2' fill='none'/%3E%3C/svg%3E")
    center / contain no-repeat;
}

.nav-link {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  color: #cbd5e1;
  text-decoration: none;
  transition: background 0.2s;
}

.nav-link:hover {
  background: rgba(255, 255, 255, 0.05);
}

/* Active state via vue-router */
.nav-link.router-link-exact-active {
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
}

.nav-link {
  position: relative;
}

/* Completion badge: green = sent to Google Sheets, grey = done, nothing sent. */
.status {
  margin-left: auto;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 700;
  line-height: 1;
  color: #fff;
}

.status.sent {
  background: #22c55e;
}

.status.done {
  background: #94a3b8;
}

/* Collapsed sidebar: pin the badge to the corner of the icon. */
.sidebar.collapsed .status {
  position: absolute;
  top: 4px;
  right: 6px;
  width: 14px;
  height: 14px;
  font-size: 10px;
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
  background: rgba(30, 41, 59, 0.95);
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
.placement-card {
  max-width: 640px;
  padding: 2rem 2.25rem;
  background: linear-gradient(180deg, rgb(var(--smile-cyan-rgb) / 0.06), transparent 40%), #0b1324;
  border: 1px solid rgb(var(--smile-cyan-rgb) / 0.45);
  border-radius: 8px;
  box-shadow: 0 0 30px rgb(var(--smile-cyan-rgb) / 0.15);
  color: var(--smile-text);
  font-family: var(--smile-body);
  clip-path: polygon(0 0, calc(100% - 18px) 0, 100% 18px, 100% 100%, 0 100%);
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
.placement-actions button {
  min-height: 48px;
  padding: 0 1.75rem;
  font-family: var(--smile-display);
  font-size: 0.8rem;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  border-radius: 4px;
  cursor: pointer;
}
.btn-primary {
  color: #fff;
  background: var(--smile-orange);
  border: none;
  box-shadow: 0 0 12px rgb(var(--smile-orange-rgb) / 0.6);
}
.btn-ghost {
  color: var(--smile-cyan);
  background: transparent;
  border: 1px solid rgb(var(--smile-cyan-rgb) / 0.45);
}
.placement-actions button:focus-visible {
  outline: 2px solid var(--smile-cyan);
  outline-offset: 3px;
}

.btn-summary {
  padding: 0.75rem 2.5rem;
  background: var(--smile-orange);
  color: #fff;
  font-family: var(--smile-display);
  font-size: 0.85rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  transition:
    box-shadow 0.2s,
    opacity 0.15s;
  box-shadow:
    0 0 12px rgb(var(--smile-orange-rgb) / 0.6),
    0 0 30px rgb(var(--smile-orange-rgb) / 0.25);
}

.btn-summary:hover {
  box-shadow:
    0 0 18px rgb(var(--smile-orange-rgb) / 0.8),
    0 0 40px rgb(var(--smile-orange-rgb) / 0.35);
}

.btn-summary:focus-visible {
  outline: 2px solid var(--smile-orange);
  outline-offset: 3px;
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
