<template>
  <header class="smile-header">
    <div class="smile-header__brand">
      <span class="smile-header__mark">SMILE</span>
      <span class="smile-header__module">{{ module }}</span>
    </div>
    <div v-if="$slots.default" class="smile-header__aside"><slot /></div>
    <ol v-if="steps" class="smile-header__steps" aria-label="Progress">
      <li v-for="(s, i) in SMILE_STEPS" :key="s.key">
        <component
          :is="clickable.includes(s.key) ? 'button' : 'span'"
          :type="clickable.includes(s.key) ? 'button' : undefined"
          class="smile-header__step"
          :class="{ 'is-active': i === activeIndex, 'is-done': activeIndex >= 0 && i < activeIndex }"
          :aria-current="i === activeIndex ? 'step' : undefined"
          @click="clickable.includes(s.key) && emit('step', s.key)"
        >
          <span class="smile-header__step-num">{{ String(i + 1).padStart(2, '0') }}</span>
          {{ s.label }}
        </component>
      </li>
    </ol>
  </header>
</template>

<script setup>
// Shared module header (styles: src/styles/smile-components.css).
import { computed } from 'vue'
import { SMILE_STEPS } from '@/styles/smileComponents.js'

const props = defineProps({
  /** Module name shown after the SMILE mark, e.g. "Speech". */
  module: { type: String, required: true },
  /** Current step: 'details' | 'setup' | 'test' | 'result', or null. */
  active: { type: String, default: null },
  /** Show the four step chips. */
  steps: { type: Boolean, default: true },
  /** Step keys that navigate when tapped (emits "step"). */
  clickable: { type: Array, default: () => [] },
})
const emit = defineEmits(['step'])

const activeIndex = computed(() => SMILE_STEPS.findIndex((s) => s.key === props.active))
</script>
