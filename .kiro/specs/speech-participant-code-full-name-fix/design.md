# Speech Participant Code Full Name Fix Bugfix Design

## Overview

The Speech module's "Participant code" is pre-filled from the session's `participant_id` when `SpeechView.vue` mounts. It should be pre-filled from the session's `full_name`. The fix is a one-line source change in the `setParticipant` call in `SpeechView.vue` (swap `sessionStore.participant_id` for `sessionStore.full_name`) plus a comment update. The existing `safeParticipantId` helper still strips filename-unsafe characters. `export.js` reads `state.meta.participant`, so JSON, CSV, WAV filenames and the Sheets row follow the corrected value with no change.

## Glossary

- **Bug_Condition (C)**: The session has a non-empty `full_name`, so Speech should be pre-filled with it but is pre-filled from `participant_id`.
- **Property (P)**: After mount, `state.meta.participant` equals `safeParticipantId(full_name)`.
- **Preservation**: Behavior for empty `full_name`, operator edits, age/sex pre-fill, store immutability, and other modules must not change.
- **SpeechView.vue**: `src/views/modules/SpeechView.vue`. Its `onMounted` hook calls `setParticipant` before `mountSpeech`.
- **setParticipant**: `src/modules/speech/src/app/state.js`. Writes `state.meta.participant`, `age` and `sex`; fields that are `undefined` are left unchanged.
- **safeParticipantId**: `src/utils/participant.js`. Removes `\ / : * ? " < > |` and control characters; returns falsy input unchanged.
- **export.js**: `src/modules/speech/src/app/export.js`. Reads `state.meta.participant` for `meta.participant` and the filename stem.

## Bug Details

### Bug Condition

The bug manifests whenever the session has a non-empty `full_name` and the Speech view mounts. The `setParticipant` call in `SpeechView.vue` (about lines 90-94) passes `safeParticipantId(sessionStore.participant_id)` as `participant`, so the field receives the ID-derived value (for example `Jane Doe - 05012025`).

**Formal Specification:**
```
FUNCTION isBugCondition(X)
  INPUT: X of type SessionIntake (participant_id, full_name)
  OUTPUT: boolean

  RETURN X.full_name is non-empty
END FUNCTION
```

### Examples

- Session `{ participant_id: "Jane Doe - 05012025", full_name: "Jane Doe" }`: actual Participant code `Jane Doe - 05012025`, expected `Jane Doe`.
- Same session, export: actual filename stem and `meta.participant` are `Jane Doe - 05012025`, expected `Jane Doe`.
- `full_name: "A/B: C"`: expected `AB C` (unsafe characters stripped; the stored value is unchanged).
- Edge: `full_name: ""` with a non-empty `participant_id`: Participant code is left unchanged for the operator to type (not bug condition).

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- Empty or missing `full_name` leaves the Participant code unchanged (`participant: undefined`).
- Operator edits to the Participant code are used for results and exports.
- Age and sex are still pre-filled from the store via `ageFromStore` and `toSpeechSex`.
- Store `full_name` and `participant_id` are never modified.
- PLR, Pronator, SmileFA and Summary views behave as before.

**Scope:**
All inputs where `full_name` is empty or missing are unaffected. Also unaffected:
- Age and sex pre-fill
- `export.js` and the Speech module internals
- Other views and the session store

## Hypothesized Root Cause

1. **Wrong store field (confirmed by code reading)**: `SpeechView.vue` reads `sessionStore.participant_id` instead of `sessionStore.full_name`. The comment above the call states this was a deliberate earlier choice ("gets the participant ID, not the full name"), which the requirements now reverse.
2. **Not a cause**: `export.js` only reads `state.meta.participant`, and `setParticipant` and `safeParticipantId` behave correctly for any string input.

## Correctness Properties

Property 1: Bug Condition - Speech Participant Code Uses Full Name

_For any_ session where the bug condition holds (`full_name` is non-empty), the fixed `SpeechView` SHALL set `state.meta.participant` to `safeParticipantId(full_name)`, and exports (JSON `meta.participant`, filename stem, CSV, WAV, Sheets row) SHALL use that value rather than the `participant_id`-derived code.

**Validates: Requirements 2.1, 2.2**

Property 2: Preservation - Non-Full-Name Behavior

_For any_ input where the bug condition does NOT hold (`full_name` empty or missing), the fixed view SHALL produce the same result as the original for the Participant code (left unchanged), and for all inputs SHALL still pre-fill age and sex from the store, honor operator edits, leave the store unmodified, and leave other modules unaffected.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**

## Fix Implementation

### Changes Required

**File**: `src/views/modules/SpeechView.vue`

**Function**: `onMounted` callback (the `setParticipant` call)

**Specific Changes**:
1. **Swap source field**: use `safeParticipantId(sessionStore.full_name) || undefined` for `participant`.
   - `|| undefined` keeps the empty-name case leaving the field unchanged (Req 3.1). It also covers a name that sanitizes to an empty string.
2. **Update comment**: replace the "participant ID, not the full name" explanation with a note that the Participant code is the session full name, sanitized for filenames, and that the stored value is not modified.
3. **No other changes**: `state.js`, `export.js`, `participant.js` and the session store stay as they are. The `safeParticipantId` name is kept to avoid scope creep, though it now receives a name.

## Testing Strategy

### Validation Approach

First surface the bug on unfixed code, then verify the fix and preservation. Tests use Vitest with Pinia, matching `src/views/__tests__/SummaryView.test.js`, and mock `setParticipant` and `mountSpeech` or read `state.meta`.

### Exploratory Bug Condition Checking

**Goal**: Show the Participant code comes from `participant_id`, confirming the root cause.

**Test Plan**: Mount `SpeechView` with a store holding distinct `participant_id` and `full_name`, and assert on the `setParticipant` argument and `state.meta.participant`. Run on UNFIXED code.

**Test Cases**:
1. **Distinct values**: `participant_id: "Jane Doe - 05012025"`, `full_name: "Jane Doe"`; expect `Jane Doe` (will fail on unfixed code)
2. **Unsafe characters**: `full_name: "A/B: C"`; expect `AB C` (will fail on unfixed code)
3. **Export stem**: after mount, the export filename stem and `meta.participant` use the full name (will fail on unfixed code)
4. **Empty name**: `full_name: ""`, `participant_id` set; expect `participant` undefined (passes on unfixed code only by coincidence when the ID is also empty; may fail on unfixed code)

**Expected Counterexamples**:
- `setParticipant` receives the sanitized `participant_id`.
- Cause: wrong store field in `SpeechView.vue`.

### Fix Checking

**Goal**: For all inputs where the bug condition holds, the fixed view sets the Participant code from `full_name`.

**Pseudocode:**
```
FOR ALL X WHERE isBugCondition(X) DO
  state := mountSpeech'(X)
  ASSERT state.meta.participant = safeParticipantId(X.full_name)
END FOR
```

### Preservation Checking

**Goal**: For all inputs where the bug condition does NOT hold, behavior matches the original.

**Pseudocode:**
```
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT mountSpeech(X) = mountSpeech'(X)
END FOR
```

**Testing Approach**: Property-based testing is recommended because it generates many name, age and sex combinations and catches edge cases (whitespace, unicode, all-unsafe strings) that hand-written cases miss.

**Test Plan**: Observe behavior on UNFIXED code for empty `full_name`, age/sex pre-fill and store contents, then write tests capturing it.

**Test Cases**:
1. **Empty name**: `participant` stays undefined and the field is left for typing.
2. **Age/sex pre-fill**: `age` and `sex` passed to `setParticipant` are unchanged for all stores.
3. **Store immutability**: `full_name` and `participant_id` equal their initial values after mount.
4. **Operator edit**: editing the field after mount changes `state.meta.participant` and exports use the edited value.

### Unit Tests

- `SpeechView` passes `safeParticipantId(full_name)` to `setParticipant` when `full_name` is non-empty.
- `participant` is `undefined` when `full_name` is empty, missing, or sanitizes to empty.
- Age and sex mapping is unchanged.

### Property-Based Tests

- For random non-empty `full_name` and `participant_id`, `participant` equals `safeParticipantId(full_name)` and contains no filename-unsafe characters.
- For random stores with empty `full_name`, `participant` is `undefined` regardless of `participant_id`.
- For random age/sex, the pre-fill is identical before and after the fix.

### Integration Tests

- Mount Speech, run a session, export, and check `meta.participant` and the filename stem use the full name.
- Edit the Participant code on the setup screen and confirm the edit reaches exports.
- Mount PLR, Pronator and SmileFA views with the same store and confirm their inputs are unchanged.
