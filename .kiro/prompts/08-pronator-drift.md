You are working in the GitHub repo rp-hpi-smile/smile-wrapper (Vue 3 + Vite + Pinia + vue-router), deployed to https://rp-hpi-smile.github.io/smile-wrapper/. The app runs on an iPad in landscape. An operator completes Intake, then runs the modules from the side menu in src/views/HubView.vue: Face (src/modules/smilefa, plain JS), Speech (src/modules/speech, plain JS), Pupil (src/modules/plr, plain JS), Pronator Drift (src/modules/pronator, React 19 + TypeScript) and the combined report (src/modules/summary).
Follow the TRON design guide in src/modules/pronator/Instructions_for_Kiro_TRON_Design_for_all_SMILE_Apps.txt and, once it exists, the shared tokens in src/styles/smile-tokens.css.

TASK: Pronator Drift module (src/modules/pronator, React 19 + TypeScript, screens in src/screens/). Camera-screen layout, completion flow and result display.

PROBLEMS SEEN ON IPAD

- AssessmentScreen.css caps the preview (.assessment-screen__preview max-width: 480px) under a 200 px countdown ring.
- CalibrationScreen shows no camera. The hold-left-arm step shows a small centred camera (~320x180).
- The countdown showed 30 for ~10 s while "Preparing assessment" was displayed.
- The instruction box and Stop Assessment were cut off at the bottom.
- CompletionScreen shows a spinner ("Playing completion message") before the result.
- ResultsScreen shows "Recorded video - No recording available" when recording was not chosen.

CHANGES

1. AssessmentScreen: the camera preview fills the content area (full available width and height, object-fit cover, mirrored as now). Overlay the countdown as a ~120 px ring top-right. Put the instruction text and Stop Assessment in a bar across the bottom of the video; Stop always visible, at least 56 px tall.
2. CalibrationScreen and the hold-left-arm step: use the same full-size live camera stage with the pose skeleton and the shoulder-height guide line, and overlay "Calibrating - hold still" with the progress bar.
3. While the pose model is loading or tracking is not yet stable, show "Get ready - keep your arms up" over the video instead of a static 30. Start the countdown only when timing really starts.
4. If a second person is detected in the frame (only if the existing detector can already report more than one person), show "Clear the frame - only the participant should be visible". Do not add a new model; if the detector cannot do this, skip this step and say so in the pull request.
5. CompletionScreen: go straight to ResultsScreen when the result is ready, and play the completion message there. Show a spinner only if processing takes longer than 1 s.
6. ResultsScreen: show the existing quality chip and any frame-rate or quality warning directly under the finding. When a warning is present, add "- low confidence: repeat with better set-up" to the finding text. Hide the Recorded video section when recording was off.

DO NOT CHANGE

- Measurements, face/pose/audio/pupil processing, scoring formulas, thresholds and interpretation logic.
- Data written to Google Sheets and to JSON/CSV/PDF exports (column names, order and values).
- Element IDs, data-testid values, route names and existing Pinia store fields.
- Any screen or module not named in this prompt.
- Pose estimation, landmark processing, drift calculation, the screen state-machine order, speech prompts and their timing.
- StartScreen and CameraSetupScreen, which were redesigned recently.

ACCEPTANCE

- At 1133x744 and 1180x820 the camera fills at least 70% of the content width on calibration, the hold step and the 30-second test, with nothing cut off and no scroll.
- The countdown never shows 30 before timing starts; Stop is always visible.
- The result appears without a spinner on a normal run; a low-frame-rate run shows the confidence note beside the finding.
- Drift values saved to Google Sheets are identical before and after for the same run.
- npm run test in src/modules/pronator shows no new failures compared with main (23 existing failures from the missing @testing-library/react do not count).
