# SMILE Wrapper Application

## Smart Monitoring for Individualized Living and Engagement

### Republic Polytechnic, School of Sports & Health

---

## Overview

Four standalone browser-based screening tools (SMILE-FA, Speech Signal Lab, PLR Screener, Pronator Drift) are unified into a single Vue 3 wrapper with a guided-dashboard onboarding flow, shared participant intake, and a combined summary screen — while preserving each module's core analysis logic as isolated sub-modules with clear boundaries.

- **Deployment URL:** https://rp-hpi-smile.github.io/smile-wrapper/

## Recommended Browsers

- Chromium-based browsers (Chrome, Edge, Brave, etc.)
- Firefox

## Usage

1. Log in:
   - Allow camera access when the browser asks. The camera needs HTTPS (or `localhost`).
   - When a face is detected, a Participant ID and Session ID are generated automatically. You can also type them in.
   - Click **Begin Session**.
2. Complete the intake form:
   - Enter the participant's full name, date of birth and sex.
   - Read the safety warning and tick all five safety confirmations.
   - Click save to open the hub.
3. Run the modules from the hub sidebar, in this order:
   - **Face** (SMILE-FA, facial asymmetry)
   - **Speech** (Speech Signal Lab)
   - **Pupil** (PLR Screener, pupillary light reflex)
   - **Arm** (Pronator Drift)

   A tick appears next to a module when it finishes. The tick shows whether results were sent to Google Sheets or nothing was sent.

4. Review the summary:
   - The **Summary** button appears once all four modules are complete.
   - It shows the session details and each module's status.
   - Click **New Participant** to reload the app and start a new session.

Session data is held in the browser's memory only. Refreshing the page ends the session and returns to the login screen.

## References

- [SMILE — Facial Asymmetry Screen](https://github.com/rp-hpi-smile/smile-fa)
- [SMILE Speech Signal Lab](https://github.com/rp-hpi-smile/speechsignal)
- [PLR Screener (pupillary light reflex) — screening & teaching demo](https://github.com/rp-hpi-smile/pupil-plr-screener)
- [Pronator Drift Computer-Vision Screening Application](https://github.com/rp-hpi-smile/pronator-drift-app)
