/**
 * Starting a new participant: send the user to the intake form, clear the
 * session store, then clear the in-memory state each module keeps for itself.
 *
 * Modules keep singleton state that outlives their view (Speech recordings,
 * Pupil subject details, Face participant meta), so each view registers a reset
 * function here once its module is loaded. Modules that were never opened have
 * nothing to clear and are never loaded just to reset them.
 */
const moduleResets = new Map()

/**
 * @param {string} name module key (smilefa | speech | plr | pronator)
 * @param {() => void | Promise<void>} reset clears that module's participant data
 */
export function registerModuleReset(name, reset) {
  moduleResets.set(name, reset)
}

/** Run every registered module reset; one failing never blocks the others. */
export async function resetModules() {
  for (const [name, reset] of moduleResets) {
    try {
      await reset()
    } catch (err) {
      console.error(`[newParticipant] could not reset ${name}`, err)
    }
  }
}

/**
 * Leave first so the current view unmounts (cameras / microphone released)
 * before anything is cleared, then reset the store and the modules.
 */
export async function startNewParticipant(router, sessionStore) {
  await router.push({ name: 'intake' })
  sessionStore.reset()
  await resetModules()
}
