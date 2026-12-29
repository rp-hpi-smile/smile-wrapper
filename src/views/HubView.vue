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
    </nav>

    <main class="content">
      <router-view />
    </main>

    <div v-if="allCompleted" class="summary-overlay" :class="{ collapsed }">
      <button type="button" class="btn-summary" @click="router.push({ name: 'summary' })">
        Summary
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { useSessionStore } from '@/stores/session.js'
import { startNewParticipant } from '@/utils/newParticipant.js'

const router = useRouter()
const collapsed = ref(false)
const items = [
  { key: 'smilefa', icon: '🙂', title: 'Face', route: '/hub/smilefa' },
  { key: 'speech', icon: '🗨️', title: 'Speech', route: '/hub/speech' },
  { key: 'plr', icon: '👁️', title: 'Pupil', route: '/hub/plr' },
  { key: 'pronator', icon: '💪', title: 'Arm', route: '/hub/pronator' },
]

const sessionStore = useSessionStore()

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
.layout {
  display: flex;
  flex-direction: row;
  height: 100vh;
  min-width: 1100px;
  overflow: hidden;
}

.sidebar {
  width: 200px;
  background: #1e293b;
  color: #fff;
  transition: width 0.3s;
  display: flex;
  flex-direction: column;
}

.sidebar.collapsed {
  width: 60px;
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

.content {
  flex: 1;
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
  left: 200px;
  right: 0;
  display: flex;
  justify-content: flex-end;
  padding: 0.75rem 2rem;
  background: rgba(30, 41, 59, 0.95);
  z-index: 900;
}

.summary-overlay.collapsed {
  left: 60px;
}

.btn-summary {
  padding: 0.75rem 2.5rem;
  background: #ff6b00;
  color: #fff;
  font-family: 'Orbitron', sans-serif;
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
    0 0 12px rgba(255, 107, 0, 0.6),
    0 0 30px rgba(255, 107, 0, 0.25);
}

.btn-summary:hover {
  box-shadow:
    0 0 18px rgba(255, 107, 0, 0.8),
    0 0 40px rgba(255, 107, 0, 0.35);
}

.btn-summary:focus-visible {
  outline: 2px solid #ff6b00;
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
