import { defineStore } from 'pinia'
import { ref } from 'vue'

function newModuleStatus() {
  return { smilefa: 'idle', speech: 'idle', plr: 'idle', pronator: 'idle' }
}

export const useSessionStore = defineStore('session', () => {
  const participant_id = ref('')
  const session_id = ref('')
  const full_name = ref('')
  const age = ref('')
  const sex = ref('')
  // Language chosen once in Intake and passed to every module
  // (a code every language-aware module supports, see utils/session.js).
  const language = ref('')
  // The iPad placement card has been acknowledged for this participant.
  const placement_ack = ref(false)

  // Per-module completion status shown as a badge in the hub nav.
  // idle = not finished, sent = Sheets send triggered, done = finished, nothing sent,
  // skipped = not done on purpose (e.g. Pupil on a device without LED control).
  const moduleStatus = ref(newModuleStatus())

  function setModuleStatus(name, status) {
    if (name in moduleStatus.value) moduleStatus.value[name] = status
  }

  function setSession(pid, sid) {
    participant_id.value = pid
    session_id.value = sid
    moduleStatus.value = newModuleStatus()
  }

  function setIntake({
    participant_id: pid,
    session_id: sid,
    full_name: name,
    age: a,
    sex: s,
    language: lang,
  }) {
    if (pid !== undefined) participant_id.value = pid
    if (sid !== undefined) session_id.value = sid
    full_name.value = name
    age.value = a
    sex.value = s
    if (lang !== undefined) language.value = lang
  }

  /** Clear the current participant so the next intake starts blank. */
  function reset() {
    participant_id.value = ''
    session_id.value = ''
    full_name.value = ''
    age.value = ''
    sex.value = ''
    language.value = ''
    placement_ack.value = false
    moduleStatus.value = newModuleStatus()
  }

  return {
    participant_id,
    session_id,
    full_name,
    age,
    sex,
    language,
    placement_ack,
    moduleStatus,
    setModuleStatus,
    setSession,
    setIntake,
    reset,
  }
})
