# Implementation Plan

- [x] 1. Write bug condition exploration test
  - **Property 1: Bug Condition** - Speech Participant Code Uses Full Name
  - **CRITICAL**: This test MUST FAIL on unfixed code - failure confirms the bug exists
  - **DO NOT attempt to fix the test or the code when it fails**
  - **NOTE**: This test encodes the expected behavior - it will validate the fix when it passes after implementation
  - **GOAL**: Surface counterexamples that demonstrate the bug exists
  - **Scoped PBT Approach**: Scope the property to non-empty `full_name` values with a distinct `participant_id`
  - Add a Vitest + Pinia test (match `src/views/__tests__/SummaryView.test.js`) that mounts `SpeechView` with `setParticipant` and `mountSpeech` mocked, or reads `state.meta`
  - Bug Condition: `isBugCondition(X)` where `X.full_name` is non-empty
  - Assert `participant` passed to `setParticipant` (and `state.meta.participant`) equals `safeParticipantId(full_name)` (Expected Behavior from design)
  - Cases: `{ participant_id: "Jane Doe - 05012025", full_name: "Jane Doe" }` expects `Jane Doe`; `full_name: "A/B: C"` expects `AB C`; export filename stem and `meta.participant` use the full name
  - Run test on UNFIXED code
  - **EXPECTED OUTCOME**: Test FAILS (this is correct - it proves the bug exists)
  - Document counterexamples found (e.g., "setParticipant receives `Jane Doe - 05012025` instead of `Jane Doe`")
  - Mark task complete when test is written, run, and failure is documented
  - _Requirements: 1.1, 1.2, 2.1, 2.2_

- [x] 2. Write preservation property tests (BEFORE implementing fix)
  - **Property 2: Preservation** - Non-Full-Name Behavior
  - **IMPORTANT**: Follow observation-first methodology
  - Observe on UNFIXED code: with `full_name` empty or missing, `participant` passed to `setParticipant` is `undefined` (use an empty `participant_id` so the observation holds on unfixed code)
  - Observe on UNFIXED code: `age` and `sex` passed to `setParticipant` come from `ageFromStore` and `toSpeechSex` for any store
  - Observe on UNFIXED code: `full_name` and `participant_id` in the store are unchanged after mount
  - Observe on UNFIXED code: editing the Participant code after mount changes `state.meta.participant` and exports use the edited value
  - Write property-based tests (random age/sex combinations, empty or missing `full_name`) asserting those observed outputs
  - Run tests on UNFIXED code
  - **EXPECTED OUTCOME**: Tests PASS (this confirms baseline behavior to preserve)
  - Mark task complete when tests are written, run, and passing on unfixed code
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

- [x] 3. Fix for Speech Participant code pre-filled from participant_id instead of full_name

  - [x] 3.1 Implement the fix
    - In `src/views/modules/SpeechView.vue`, in the `onMounted` `setParticipant` call, replace `safeParticipantId(sessionStore.participant_id)` with `safeParticipantId(sessionStore.full_name) || undefined`
    - `|| undefined` keeps an empty or fully-sanitized-away name leaving the field unchanged
    - Update the comment above the call: the Participant code is the session full name, sanitized for filenames, and the stored value is not modified
    - Do not change `state.js`, `export.js`, `participant.js` or the session store
    - _Bug_Condition: isBugCondition(X) where X.full_name is non-empty_
    - _Expected_Behavior: state.meta.participant = safeParticipantId(X.full_name)_
    - _Preservation: empty full_name leaves participant undefined; age/sex pre-fill, operator edits, store immutability and other modules unchanged_
    - _Requirements: 2.1, 2.2, 3.1, 3.2, 3.3, 3.4, 3.5_

  - [x] 3.2 Verify bug condition exploration test now passes
    - **Property 1: Expected Behavior** - Speech Participant Code Uses Full Name
    - **IMPORTANT**: Re-run the SAME test from task 1 - do NOT write a new test
    - The test from task 1 encodes the expected behavior
    - When this test passes, it confirms the expected behavior is satisfied
    - Run bug condition exploration test from step 1
    - **EXPECTED OUTCOME**: Test PASSES (confirms bug is fixed)
    - _Requirements: 2.1, 2.2_

  - [x] 3.3 Verify preservation tests still pass
    - **Property 2: Preservation** - Non-Full-Name Behavior
    - **IMPORTANT**: Re-run the SAME tests from task 2 - do NOT write new tests
    - Run preservation property tests from step 2
    - **EXPECTED OUTCOME**: Tests PASS (confirms no regressions)
    - Confirm all tests still pass after fix (no regressions)
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

- [x] 4. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Treat whitespace-only full_name as empty
  - In `src/views/modules/SpeechView.vue`, trim `sessionStore.full_name` before sanitizing so a whitespace-only name yields `undefined` (field left unchanged): `participant: safeParticipantId((sessionStore.full_name ?? '').trim()) || undefined` (or equivalent; handle non-string values safely)
  - Add a test case to `src/views/modules/__tests__/SpeechView.preservation.test.js` (or `SpeechView.test.js`) asserting a whitespace-only `full_name` (e.g. `"   "`) passes `participant: undefined` to `setParticipant`, and that non-empty names still map to `safeParticipantId(full_name)`
  - Make the bug-condition property in `SpeechView.test.js` consistent if needed: filter generated names to those with a non-empty trimmed sanitized value
  - Run the full suite with `npx.cmd vitest --run` and confirm all tests pass
  - _Requirements: 3.1, 2.1_
