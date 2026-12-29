<template>
  <div class="smile-notice" :class="{ 'is-open': open }" role="note">
    <p class="smile-notice__body"><slot /></p>
    <button
      type="button"
      class="smile-notice__more"
      :aria-expanded="String(open)"
      @click="open = !open"
    >
      {{ open ? 'Less' : 'More' }}
    </button>
    <div v-if="$slots.actions" class="smile-notice__actions"><slot name="actions" /></div>
  </div>
</template>

<script setup>
// Slim amber notice: the full disclaimer stays in the DOM and is shown on one
// line until "More" is pressed (styles: src/styles/smile-components.css).
import { ref } from 'vue'

const open = ref(false)
</script>
