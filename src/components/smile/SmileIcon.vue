<template>
  <svg
    class="smile-icon"
    viewBox="0 0 24 24"
    width="24"
    height="24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.6"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <path v-for="(d, i) in PATHS[name] || []" :key="i" :d="d" />
  </svg>
</template>

<script setup>
// Thin line icons (24 px grid, stroke = currentColor) replacing emoji.
defineProps({
  /** face | speech | pupil | arm | menu | tick | minus | phone | rotate */
  name: { type: String, required: true },
})

const PATHS = {
  face: [
    'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z',
    'M9 10h.01',
    'M15 10h.01',
    'M8.5 14.5c1.9 2 5.1 2 7 0',
  ],
  speech: [
    'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z',
    'M5.5 11.5a6.5 6.5 0 0 0 13 0',
    'M12 18v3',
  ],
  pupil: [
    'M2.5 12s3.5-6.5 9.5-6.5s9.5 6.5 9.5 6.5s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z',
    'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z',
  ],
  arm: ['M3 13h9l3-3h4', 'M3 17h10l3-3h3', 'M19 10v4', 'M12 13v4'],
  menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
  tick: ['M5 12.5l4.2 4L19 7'],
  minus: ['M6 12h12'],
  phone: [
    'M5 4h3l2 5l-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  ],
  rotate: ['M20 12a8 8 0 1 1-2.3-5.6', 'M20 4v4h-4'],
}
</script>
