# Implementation Plan: Intake-First Login Flow

## Overview

Implementation language is JavaScript (Vue 3, Pinia, Vue Router), as used in the existing codebase. The plan first adds the pure helpers and the store change, then the router and views that use them, and finally the optional tests. The repository has no test framework installed, so the optional test tasks begin with installing one.

## Tasks

- [x] 1. Add participant ID helpers
  - [x] 1.1 Add `safeParticipantId` and `formatParticipantId` to `src/utils/participant.js`
    - `safeParticipantId(id)` removes `\ / : * ? " < > |` and control characters (U+0000–U+001F, U+007F); returns falsy input unchanged
    - `formatParticipantId(fullName, date = new Date())` returns `—` for empty or whitespace-only names, otherwise `<fullName> - DDMMYYYY` with zero-padded local day and month
    - Export both so they can be unit tested and imported by the views
    - _Requirements: 4.2, 4.3, 4.4, 6.2_

- [x] 2. Extend SessionStore
  - [x] 2.1 Extend `setIntake` in `src/stores/session.js` to accept `participant_id` and `session_id`
    - Rename destructured parameters (for example `pid`, `sid`) to avoid shadowing the refs
    - Set `participant_id` and `session_id` only when provided, then set `full_name`, `age`, `sex`
    - Leave `setSession` in place
    - _Requirements: 5.1_

- [x] 3. Update the router
  - [x] 3.1 Make IntakeView the root route in `src/router/index.js`
    - Remove the `login` route and the `LoginView` import
    - Change the `intake` route path to `/`, keeping its name
    - Do not delete `src/views/LoginView.vue`
    - _Requirements: 1.1, 1.2, 1.3_

- [x] 4. Update IntakeView
  - [x] 4.1 Generate Session_ID on load and show it in the Header
    - Add `generateSessionId()` using `md5` of `Date.now()` plus a random component, with no participant-identifying input
    - Hold the value in a plain `const` computed once in setup
    - Replace the `sessionStore.session_id` binding in the Header with this value, keeping the same position and format
    - _Requirements: 2.1, 2.2, 2.3_

  - [x] 4.2 Remove random intake and compute live Participant_ID
    - Remove the `useRandomIntake` import, the `generateRandomData` call, and the populating `watch`
    - Add `participantId = computed(() => formatParticipantId(form.full_name))` and bind it in the Header in place of `sessionStore.participant_id`
    - Confirm Full Name, Age, and Sex are empty on load
    - _Requirements: 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 4.4_

  - [x] 4.3 Store everything in one call on Save
    - In `handleSave`, keep the `isFormComplete` guard, call `sessionStore.setIntake` once with `participant_id`, `session_id`, `full_name`, `age`, `sex`, then `router.push({ name: 'hub' })`
    - Ensure no store setter is called anywhere else in the component
    - _Requirements: 5.1, 5.2, 5.3, 5.4_

- [x] 5. Use a safe participant ID in SpeechView
  - [x] 5.1 Update `src/views/modules/SpeechView.vue`
    - Import `safeParticipantId` and pass `safeParticipantId(sessionStore.participant_id) || undefined` as `participant` to `setParticipant`
    - Do not write to `sessionStore.participant_id`
    - _Requirements: 6.1, 6.2, 6.3_

- [x] 6. Checkpoint - Ensure the app works after the code changes
  - Ensure all tests pass, ask the user if questions arise.

- [ ]* 7. Add tests
  - [ ]* 7.1 Install and configure a test framework
    - Add `vitest`, `@vue/test-utils`, `jsdom`, and `fast-check` as dev dependencies
    - Configure the vitest environment and add a `test` script that runs once
    - _Requirements: 1.1_

  - [ ]* 7.2 Write property test for Participant_ID formatting
    - **Property 3: Participant_ID formatting is a pure, synchronous function of Full_Name and date**
    - **Validates: Requirements 4.1, 4.2, 4.3, 4.4**

  - [ ]* 7.3 Write property test for safe participant ID
    - **Property 8: Safe_Participant_ID strips every reserved character and nothing else observable**
    - **Validates: Requirements 6.1, 6.2**

  - [ ]* 7.4 Write property test for sanitizing without mutating the store
    - **Property 9: Sanitizing for export does not mutate the stored Participant_ID**
    - **Validates: Requirements 6.3**

  - [ ]* 7.5 Write property tests for Session_ID behavior
    - **Property 1: Session ID is generated once per load and is independent of identifying data**
    - **Validates: Requirements 2.1**
    - **Property 2: Session ID is stable under Full_Name edits**
    - **Validates: Requirements 2.3**

  - [ ]* 7.6 Write property test for Save persisting data
    - **Property 4: Save persists exactly the displayed identifiers and intake data in one operation**
    - **Validates: Requirements 5.1**

  - [ ]* 7.7 Write property test for Save navigation
    - **Property 5: Save navigates to the Hub only after storing**
    - **Validates: Requirements 5.2**

  - [ ]* 7.8 Write property test for disabled Save
    - **Property 6: Save is disabled whenever the form is incomplete**
    - **Validates: Requirements 5.3**

  - [ ]* 7.9 Write property test for untouched store before Save
    - **Property 7: The SessionStore is untouched prior to Save**
    - **Validates: Requirements 5.4**

  - [ ]* 7.10 Write unit tests for router and IntakeView examples
    - Root path resolves to IntakeView, no `login` route exists, `LoginView.vue` still exists
    - Demographics fields are empty on mount, `useRandomIntake` is not used in IntakeView
    - Header shows Session ID in the same row as before; `formatParticipantId` for a single-digit day and month and for an empty name
    - SpeechView calls `setParticipant` with the sanitized id for an input containing `/` and `:`
    - _Requirements: 1.1, 1.2, 1.3, 2.2, 3.1, 3.3, 4.3, 4.4, 6.1_

- [x] 8. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- `formatParticipantId` is placed in `src/utils/participant.js` (the design shows it inside IntakeView) so it can be unit tested directly
- Each task references specific requirements for traceability
- Property tests validate universal correctness properties from the design

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "2.1", "3.1"] },
    { "id": 1, "tasks": ["4.1", "5.1"] },
    { "id": 2, "tasks": ["4.2"] },
    { "id": 3, "tasks": ["4.3"] },
    { "id": 4, "tasks": ["6"] },
    { "id": 5, "tasks": ["7.1"] },
    { "id": 6, "tasks": ["7.2", "7.3", "7.4", "7.5", "7.6", "7.7", "7.8", "7.9", "7.10"] },
    { "id": 7, "tasks": ["8"] }
  ]
}
```
