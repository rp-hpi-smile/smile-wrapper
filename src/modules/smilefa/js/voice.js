/**
 * SMILE-FA — voice.js  (T-13)
 *
 * Spoken prompts via the Web Speech API (speechSynthesis) with graceful
 * fallback to on-screen text only when speech is unavailable or disabled
 * (tech.md). Language-aware; picks a matching voice when present.
 *
 * @module voice
 */

const BCP47 = { en: 'en-US', zh: 'zh-CN', ms: 'ms-MY', ta: 'ta-IN' };

let enabled = true;
let unlocked = false;
/** Keep a reference so iOS does not garbage-collect the utterance before it ends. */
let current = null;
let lang = 'en';
/** @type {SpeechSynthesisVoice[]} */
let voices = [];

/** @returns {boolean} whether speechSynthesis exists */
export const isSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Enable/disable spoken output (text prompts still shown by the UI). */
export function setVoiceEnabled(on) { enabled = !!on; }

/** Set current language for voice selection. */
export function setVoiceLang(l) { lang = l in BCP47 ? l : 'en'; }

/** Cache available voices (they load asynchronously in some browsers). */
function refreshVoices() {
  if (!isSupported()) return;
  voices = window.speechSynthesis.getVoices();
}

if (isSupported()) {
  refreshVoices();
  window.speechSynthesis.onvoiceschanged = refreshVoices;
}

/** Pick the best voice for the current language, or null. */
function pickVoice() {
  const target = BCP47[lang];
  return (
    voices.find((v) => v.lang === target) ||
    voices.find((v) => v.lang && v.lang.startsWith(lang)) ||
    null
  );
}

/**
 * Speak a phrase. No-op (resolves immediately) if unsupported or disabled.
 * Cancels any in-progress utterance first so prompts don't queue up.
 * @param {string} text
 * @returns {Promise<void>}
 */
export function speak(text) {
  if (!enabled || !isSupported() || !text) return Promise.resolve();
  return new Promise((resolve) => {
    try {
      const synth = window.speechSynthesis;
      if (synth.speaking || synth.pending) synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      current = u;
      u.lang = BCP47[lang] || 'en-US';
      const v = pickVoice();
      if (v) u.voice = v;
      u.rate = 0.98;
      u.onend = () => resolve();
      u.onerror = () => resolve();
      if (synth.paused) synth.resume();
      synth.speak(u);
    } catch {
      resolve();
    }
  });
}

/**
 * iOS/iPadOS Safari only allows speechSynthesis after a speak() call made
 * inside a user gesture. Call this synchronously from a tap/click handler
 * (e.g. the Begin button) so later prompts, issued after async camera/model
 * setup, are audible.
 */
export function unlockVoice() {
  if (!isSupported() || unlocked) return;
  try {
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    window.speechSynthesis.speak(u);
    unlocked = true;
  } catch {
    /* ignore */
  }
}

/** Stop any current speech. */
export function stopSpeaking() {
  if (isSupported()) window.speechSynthesis.cancel();
}
