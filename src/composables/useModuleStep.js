import { ref, onMounted, onUnmounted } from 'vue'
import { stepFromMessage } from '@/utils/session.js'

/**
 * Current header step of the embedded module, from the step field of its
 * {type:'smile:phase'} messages ('details' | 'setup' | 'test' | 'result').
 * A message with step null clears the highlight.
 * @param {string|null} [initial]
 */
export function useModuleStep(initial = null) {
  const step = ref(initial)
  function onMessage(event) {
    const s = stepFromMessage(event)
    if (s !== undefined) step.value = s
  }
  onMounted(() => window.addEventListener('message', onMessage))
  onUnmounted(() => window.removeEventListener('message', onMessage))
  return step
}
