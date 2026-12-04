# Design Document

## Overview

This feature removes LoginView from the navigable app and makes IntakeView the entry screen. IntakeView takes over Session_ID generation (using a timestamp+randomness seed, not derived from any participant-identifying value), computes Participant_ID live from the typed Full_Name and the local date, leaves demographics empty on load, and persists everything to SessionStore in one call on Save before navigating to the Hub. SpeechView sanitizes Participant_ID into a filename-safe form before handing it to the Speech module, without mutating the stored Participant_ID.

The change touches four files:
- `src/router/index.js` — route table
- `src/views/IntakeView.vue` — session id generation, live participant id, save flow
- `src/views/modules/SpeechView.vue` — safe participant id for export
- `src/utils/participant.js` — add a `safeParticipantId` helper (keeps sanitization logic unit-testable and reusable, consistent with the other store-to-module adapters already in this file)

`src/views/LoginView.vue` is left in place but unrouted, per Requirement 1.3.

## Architecture

```
Router ("/")
   │
   ▼
IntakeView (mounted)
   │  on mount: session_id = generateSessionId()  // md5(timestamp + random), independent of name
   │  on Full_Name input: participant_id = formatParticipantId(full_name, new Date())
   │
   ▼ (Save, form complete)
SessionStore.setIntake({ participant_id, session_id, full_name, age, sex })
   │
   ▼
Router.push({ name: 'hub' })
   │
   ▼
SpeechView (mounted under Hub)
   │  participant passed to Speech = safeParticipantId(sessionStore.participant_id)
   ▼
Speech module (state.meta.participant) — unaware of sanitization, unaware this value differs from the raw id
```

SessionStore itself is unchanged in shape; only how/when its setters are called moves from LoginView to IntakeView. `setIntake` already exists and takes `{ full_name, age, sex }` — it is extended to also accept `participant_id` and `session_id`, replacing the current two-call sequence (`setSession` then `setIntake`) with a single call, satisfying Requirement 5.1's "one operation."

## Components and Interfaces

### Router (`src/router/index.js`)

- Remove the `{ path: '/', name: 'login', component: LoginView }` route and the `LoginView` import.
- Change the existing `/intake` route's path to `/` (name stays `intake`), so IntakeView is what renders at the root.
- All other routes (`/summary`, `/hub` and its children, `/app` and its children) stay as-is.

```js
// src/router/index.js (relevant excerpt)
const router = createRouter({
  history: createMemoryHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'intake',
      component: () => import('../views/IntakeView.vue'),
    },
    // '/summary', '/hub' (+children), '/app' (+children) unchanged
  ],
})
```

### SessionStore (`src/stores/session.js`)

Extend `setIntake` to also accept and set `participant_id` and `session_id`, so IntakeView can store everything in one call. `setSession` is left in place (LoginView, though unrouted, still calls it, and removing it would be an unrequested change to a kept file).

```js
// src/stores/session.js (relevant excerpt)
function setIntake({ participant_id, session_id, full_name, age, sex }) {
  if (participant_id !== undefined) participant_id.value = participant_id
  if (session_id !== undefined) session_id.value = session_id
  full_name.value = full_name
  age.value = age
  sex.value = sex
}
```

Note: the parameter name and the ref both being named `participant_id`/`session_id` requires renaming inside the function body to avoid shadowing (e.g. destructure as `pid`/`sid` and assign to `participant_id.value`/`session_id.value`). This is an implementation detail resolved during coding, not a design-level ambiguity.

### IntakeView (`src/views/IntakeView.vue`)

Responsibilities added/changed:

1. **Session ID generation on load** (Requirement 2). On `setup()` (synchronously, not inside a watcher), generate one Session_ID using the same method LoginView uses — `md5` of a random/time-based seed — but the seed must not depend on any participant-identifying value. LoginView currently seeds with `participant_id + ':' + Date.now()`; IntakeView instead seeds with a timestamp plus an independent random component only:

   ```js
   // src/views/IntakeView.vue
   import { md5 } from '../utils/md5.js'

   function generateSessionId() {
     const seed = Date.now() + ':' + Math.random().toString(36).slice(2)
     return md5(seed)
   }

   const sessionId = generateSessionId() // computed once, at module/setup scope — not reactive, not re-derived
   ```

   This value is held locally (a plain `const`, not a `ref`, since it never changes for the life of the component — satisfying 2.3) and rendered directly in the header in place of `sessionStore.session_id`.

2. **Empty demographics, no random intake** (Requirement 3). Remove the `useRandomIntake` import, the `generateRandomData` call, and the `watch` block that populates `form` from it. `form` is initialized with empty strings as it already is; with the watcher removed, it now stays empty until the user types.

3. **Live Participant_ID** (Requirement 4). Add a pure formatting function and a `computed` that re-evaluates on every `form.full_name` change:

   ```js
   function formatParticipantId(fullName, date = new Date()) {
     if (fullName.trim() === '') return '—'
     const p = (n) => String(n).padStart(2, '0')
     const ddmmyyyy = `${p(date.getDate())}${p(date.getMonth() + 1)}${date.getFullYear()}`
     return `${fullName} - ${ddmmyyyy}`
   }

   const participantId = computed(() => formatParticipantId(form.full_name))
   ```

   The header's `{{ sessionStore.participant_id || '—' }}` binding is replaced with `{{ participantId }}`, and the Session ID row's `{{ sessionStore.session_id || '—' }}` is replaced with `{{ sessionId }}`. Because `participantId` is a `computed` driven directly by `form.full_name` (a `v-model`-bound reactive property), Vue updates it synchronously within the same input event, satisfying 4.1.

4. **Store on Save** (Requirement 5). `handleSave` is unchanged in its guard (`if (!isFormComplete.value) return`) but now calls the extended `setIntake` once with all fields, then navigates:

   ```js
   function handleSave() {
     if (!isFormComplete.value) return
     sessionStore.setIntake({
       participant_id: participantId.value,
       session_id: sessionId,
       full_name: form.full_name,
       age: form.age,
       sex: form.sex,
     })
     router.push({ name: 'hub' })
   }
   ```

   `isFormComplete` (existing computed) already disables Save while any demographic field is blank or any safety checkbox is unchecked, satisfying 5.3. Since nothing in IntakeView calls any store setter outside `handleSave`, 5.4 holds by construction — only the Save click can mutate the store.

### SpeechView (`src/views/modules/SpeechView.vue`)

Use a sanitized participant id when pre-filling Speech's state, instead of the raw store value:

```js
import { ageFromStore, toSpeechSex, safeParticipantId } from '@/utils/participant.js'
// ...
setParticipant({
  participant: safeParticipantId(sessionStore.participant_id) || undefined,
  age: ageFromStore(sessionStore.age),
  sex: toSpeechSex(sessionStore.sex),
})
```

`sessionStore.participant_id` itself is only read here, never written, so the store's stored value is untouched (Requirement 6.3).

### participant.js (`src/utils/participant.js`)

Add the sanitizer alongside the existing store-adapter helpers:

```js
/** Participant ID with filename-unsafe characters removed: \ / : * ? " < > | and control chars (U+0000–U+001F, U+007F). */
export function safeParticipantId(participantId) {
  if (!participantId) return participantId
  return participantId.replace(/[\\/:*?"<>|\x00-\x1f\x7f]/g, '')
}
```

## Data Models

No new persisted shapes. `SessionStore` state fields (`participant_id`, `session_id`, `full_name`, `age`, `sex`, `moduleStatus`) are unchanged; only the `setIntake` action signature grows to take `participant_id` and `session_id` as optional keys.

| Field | Type | Source |
|---|---|---|
| `sessionId` (IntakeView local) | `string` | `md5(Date.now() + ':' + random)`, generated once on mount |
| `participantId` (IntakeView computed) | `string` | `formatParticipantId(form.full_name)`, re-evaluated on every keystroke |
| `SessionStore.participant_id` | `string` | Set once, on Save |
| `SessionStore.session_id` | `string` | Set once, on Save, from `sessionId` |
| Speech's `state.meta.participant` | `string` | `safeParticipantId(SessionStore.participant_id)`, set on SpeechView mount |

## Error Handling

- **Empty Full_Name**: `formatParticipantId` returns `'—'` rather than throwing or producing `' - DDMMYYYY'`. `isFormComplete` already prevents Save while `full_name` is blank, so `'—'` can never reach the store.
- **Save with incomplete form**: `handleSave` returns early; no store mutation, no navigation. Covered by the existing `isFormComplete` guard — no new error path needed.
- **Participant_ID with reserved filename characters**: Not an error — `safeParticipantId` deterministically strips the character rather than rejecting the input, since the demographic form does not restrict what a name can contain and export must still succeed (Requirement 6).
- **`safeParticipantId` given falsy input**: returns the input unchanged (`''`, `undefined`, `null` are not strings to clean); `setParticipant` already treats `undefined` as "leave field unchanged," so `|| undefined` in SpeechView preserves that fallback behavior.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system—essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Session ID is generated once per load and is independent of identifying data

For any sequence of mounts of IntakeView, each mount produces exactly one non-empty Session_ID, and the Session_ID produced never equals, contains, or is derived in a reversible way from any Full_Name value typed in that or any other session (i.e., it is a function of a timestamp and an independent random value only, never of Full_Name or Participant_ID).

**Validates: Requirements 2.1**

### Property 2: Session ID is stable under Full_Name edits

For any initial Session_ID produced on mount and for any sequence of edits to Full_Name (including empty, whitespace-only, unicode, and repeated edits) made while IntakeView remains mounted, the displayed and in-memory Session_ID after the edits is identical to the Session_ID observed immediately after mount.

**Validates: Requirements 2.3**

### Property 3: Participant_ID formatting is a pure, synchronous function of Full_Name and date

For any non-empty Full_Name string and any date, `formatParticipantId(fullName, date)` returns exactly `${fullName} - ${DD}${MM}${YYYY}` where `DD` and `MM` are the local day and month zero-padded to two digits and `YYYY` is the four-digit local year; for the empty string or a string containing only whitespace, it returns `—`. Re-evaluating the Header's Participant_ID immediately after any Full_Name input event always equals `formatParticipantId` applied to the new value.

**Validates: Requirements 4.1, 4.2, 4.3, 4.4**

### Property 4: Save persists exactly the displayed identifiers and intake data in one operation

For any form state where every Demographics_Field is non-empty and every safety item is confirmed, activating Save results in `SessionStore.participant_id`, `SessionStore.session_id`, `SessionStore.full_name`, `SessionStore.age`, and `SessionStore.sex` all equaling, respectively, the Participant_ID and Session_ID shown in the Header and the values of `form.full_name`/`form.age`/`form.sex` at the moment Save was activated, with all five fields updated together rather than through separate observable steps.

**Validates: Requirements 5.1**

### Property 5: Save navigates to the Hub only after storing

For any form state that is complete at the moment Save is activated, the application's active route is `hub` after Save completes, and the SessionStore update described in Property 4 has occurred by the time that navigation happens.

**Validates: Requirements 5.2**

### Property 6: Save is disabled whenever the form is incomplete

For any form state missing at least one non-empty Demographics_Field value or at least one confirmed safety item, the Save control is disabled, and activating it (if forced) performs no SessionStore mutation and no navigation.

**Validates: Requirements 5.3**

### Property 7: The SessionStore is untouched prior to Save

For any sequence of user interactions with IntakeView (typing into any Demographics_Field, toggling any safety checkbox, in any order and any number of times) that does not include activating Save, `SessionStore.participant_id`, `SessionStore.session_id`, `SessionStore.full_name`, `SessionStore.age`, and `SessionStore.sex` remain equal to their values immediately after IntakeView mounted.

**Validates: Requirements 5.4**

### Property 8: Safe_Participant_ID strips every reserved character and nothing else observable

For any Participant_ID string, `safeParticipantId(participantId)` returns a string that contains none of the characters `\ / : * ? " < > |` and no control characters (U+0000–U+001F, U+007F), and SpeechView passes this sanitized value, not the raw Participant_ID, into Speech's participant field whenever it is non-empty.

**Validates: Requirements 6.1, 6.2**

### Property 9: Sanitizing for export does not mutate the stored Participant_ID

For any Participant_ID string stored in SessionStore (including ones containing reserved or control characters), after SpeechView computes and uses the Safe_Participant_ID for export, `SessionStore.participant_id` is bit-for-bit identical to its value beforehand.

**Validates: Requirements 6.3**

## Testing Strategy

**Unit tests** (examples and edge cases, not property-driven):
- Router: root path (`/`) resolves to IntakeView's component; no route named `login` exists in the route table; `src/views/LoginView.vue` still exists on disk.
- IntakeView: on mount, all three Demographics_Fields render empty; `useRandomIntake` is not imported/used anywhere in the file.
- IntakeView: Header displays Session_ID in the same DOM position/label (`Session ID` row) as before this feature.
- `formatParticipantId`: boundary example for a single-digit day/month (e.g. 1 Jan) to visually confirm zero-padding, and the literal `—` case for an empty name.
- SpeechView: `setParticipant` is called with the sanitized id, verified against one concrete Participant_ID containing a `/` and a `:`.

**Property tests** (minimum 100 iterations each, tagged with feature and property number):
- Property 1 & 2: generate random Full_Name strings (including unicode, empty, whitespace) and random mount timings; assert Session_ID is present, well-formed, and unchanged across edits, and assert no Session_ID value generated across many mounts ever matches or embeds any Full_Name/Participant_ID used in those mounts.
- Property 3: generate random non-empty strings for Full_Name and random dates (including month/day boundaries like the 1st, the 9th, and leap-day) via a mockable clock; assert the formatted output matches the pattern exactly, and assert the `—` fallback for empty/whitespace-only names.
- Property 4, 5, 6, 7: generate random complete and random incomplete form states (randomly omit one required field or one safety confirmation) and random interaction sequences (including sequences with no Save); assert store state and route name match the property statements.
- Property 8 & 9: generate random strings biased toward injecting the reserved/control characters at random positions; assert the sanitized output excludes them all and the original stored string is unchanged.
