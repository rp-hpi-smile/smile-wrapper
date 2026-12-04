# Bugfix Requirements Document

## Introduction

The Speech module's "Participant code" is pre-filled from the session's participant ID (`participant_id`) when the module mounts. It should be pre-filled from the session's `full_name`. The value flows into the Speech setup field, the results identity strip, the exported JSON `meta.participant`, the export filenames (`src/modules/speech/src/app/export.js`), and the optional Sheets row. Users therefore see and export an ID-derived code instead of the participant's full name.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN the Speech module mounts and the session has a non-empty `full_name` THEN the system pre-fills the Participant code with the session `participant_id` (sanitized) instead of `full_name`
1.2 WHEN the Speech results are exported (JSON, CSV, WAV) THEN the system sets `meta.participant` and the filename stem from the `participant_id`-derived code instead of the session `full_name`

### Expected Behavior (Correct)

2.1 WHEN the Speech module mounts and the session has a non-empty `full_name` THEN the system SHALL pre-fill the Participant code with the session `full_name`, with filename-unsafe characters removed
2.2 WHEN the Speech results are exported (JSON, CSV, WAV) THEN the system SHALL use the `full_name`-derived Participant code for `meta.participant` and the filename stem

### Unchanged Behavior (Regression Prevention)

3.1 WHEN the session `full_name` is empty or missing THEN the system SHALL CONTINUE TO leave the Participant code unchanged so the operator can type it
3.2 WHEN the operator edits the Participant code on the Speech setup screen THEN the system SHALL CONTINUE TO use the edited value for results and exports
3.3 WHEN the Speech module mounts THEN the system SHALL CONTINUE TO pre-fill age and sex from the session store
3.4 WHEN the Speech module reads the session THEN the system SHALL CONTINUE TO leave the stored `full_name` and `participant_id` unmodified
3.5 WHEN other modules (PLR, Pronator, SmileFA) read the session THEN the system SHALL CONTINUE TO behave as before

## Bug Condition

```pascal
FUNCTION isBugCondition(X)
  INPUT: X of type SessionIntake (participant_id, full_name)
  OUTPUT: boolean

  RETURN X.full_name is non-empty
END FUNCTION

// Property: Fix Checking
FOR ALL X WHERE isBugCondition(X) DO
  state ← mountSpeech'(X)
  ASSERT state.meta.participant = safe(X.full_name)
    AND state.meta.participant ≠ safe(X.participant_id) (unless equal by coincidence)
END FOR

// Property: Preservation Checking
FOR ALL X WHERE NOT isBugCondition(X) DO
  ASSERT F(X) = F'(X)
END FOR
```

Counterexample: session `{ participant_id: "Jane Doe - 05012025", full_name: "Jane Doe" }` yields Participant code `Jane Doe - 05012025`; expected `Jane Doe`.

Note: a whitespace-only `full_name` counts as empty (requirement 3.1).

Note: the defect sits in `src/views/modules/SpeechView.vue` (`setParticipant` call). `export.js` reads `state.meta.participant` and needs no source change beyond consuming the corrected value.
