/**
 * Speech System - Manages text-to-speech and caption synchronization.
 *
 * Selects the most natural-sounding English voice from speechSynthesis.getVoices()
 * (neural / premium / enhanced voices first; robotic legacy voices last),
 * speaks sentence by sentence with short natural pauses,
 * maps 130-160 WPM to SpeechSynthesisUtterance.rate (~0.85-1.05),
 * emits caption events synchronized with onstart/onend,
 * and falls back to on-screen-only captions if speechSynthesis is unavailable.
 *
 * Implements retry logic: on speech failure, retry once, then fallback to text-only.
 */

// ─── Interfaces ──────────────────────────────────────────────────────────────

export interface SpeechOptions {
  /** Speech rate in WPM (130-160), mapped to SpeechSynthesis rate (~0.85-1.05) */
  rate?: number;
  /** Volume from 0.0 to 1.0 */
  volume?: number;
  /** Called when speech starts */
  onStart?: () => void;
  /** Called when speech ends */
  onEnd?: () => void;
  /** Called on speech error */
  onError?: (error: SpeechSynthesisErrorEvent) => void;
}

export interface ISpeechSystem {
  speak(text: string, options?: SpeechOptions): Promise<void>;
  cancel(): void;
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  isAvailable(): boolean;
  getCurrentCaption(): string | null;
  onCaptionChange(callback: (caption: string | null) => void): void;
  offCaptionChange?(callback: (caption: string | null) => void): void;
  prime?(): void;
}

// ─── Types ───────────────────────────────────────────────────────────────────

type CaptionChangeCallback = (caption: string | null) => void;

// ─── Constants ───────────────────────────────────────────────────────────────

/**
 * Maps WPM to SpeechSynthesis rate.
 * 130 WPM ≈ rate 0.85
 * 150 WPM ≈ rate 1.0 (default)
 * 160 WPM ≈ rate 1.05
 */
const MIN_WPM = 130;
const MAX_WPM = 160;
const MIN_RATE = 0.85;
const MAX_RATE = 1.05;
const DEFAULT_WPM = 150;


// ─── Utility Functions ───────────────────────────────────────────────────────

/**
 * Maps a WPM value (130-160) to a SpeechSynthesis rate (0.85-1.05).
 * Values outside range are clamped.
 */
export function wpmToRate(wpm: number): number {
  const clampedWpm = Math.max(MIN_WPM, Math.min(MAX_WPM, wpm));
  const normalized = (clampedWpm - MIN_WPM) / (MAX_WPM - MIN_WPM);
  return MIN_RATE + normalized * (MAX_RATE - MIN_RATE);
}

/**
 * Estimates the duration (ms) to display a caption at the given WPM.
 * Used for fallback mode when speech synthesis is unavailable.
 */
export function estimateCaptionDurationMs(text: string, wpm: number = DEFAULT_WPM): number {
  const wordCount = text.split(/\s+/).filter((w) => w.length > 0).length;
  if (wordCount === 0) return 1000; // minimum 1 second for empty/whitespace
  const minutes = wordCount / wpm;
  const ms = minutes * 60 * 1000;
  // Minimum 1 second, maximum 30 seconds
  return Math.max(1000, Math.min(30000, ms));
}

/** Voices known to sound robotic (legacy desktop SAPI / eSpeak / novelty). */
const ROBOTIC_VOICE_PATTERNS = [
  /\bmicrosoft (david|zira|mark|hazel|george|susan|james|catherine|richard|linda|sean|heera|ravi)\b(?!.*natural)/i,
  /espeak/i,
  /\bfred\b|\balbert\b|\bjunior\b|\bralph\b|\bkathy\b|\bvicki\b|\bvictoria\b/i,
];

/** Novelty voices to never use. */
const NOVELTY_KEYWORDS = [
  'whisper',
  'singing',
  'novelty',
  'cartoon',
  'robotic',
  'alien',
  'monster',
  'child',
  'kid',
  'zarvox',
  'trinoids',
  'hysterical',
  'bells',
  'boing',
  'bad news',
  'good news',
  'bubbles',
  'cellos',
  'deranged',
  'pipe organ',
  'organ',
  'jester',
  'superstar',
  'wobble',
];

/** Locale preference for an English-speaking participant in Singapore. */
const LOCALE_BONUS: Record<string, number> = {
  'en-SG': 12,
  'en-GB': 10,
  'en-US': 8,
  'en-AU': 6,
  'en-IE': 5,
  'en-NZ': 5,
  'en-CA': 5,
  'en-IN': 4,
};

/**
 * Scores a voice for how natural (human-like) it is likely to sound.
 * Higher is better. Negative means "avoid unless nothing else exists".
 *
 * Signals, strongest first:
 *  - Edge / Windows neural voices: "… Online (Natural) …", "Neural"
 *  - Apple downloadable voices: "(Premium)", "(Enhanced)", Siri voices
 *  - Google network voices on Chrome / Android ("Google UK English Female")
 *  - Robotic legacy voices (Microsoft David/Zira desktop, eSpeak) are penalised
 */
export function scoreVoiceNaturalness(v: SpeechSynthesisVoice): number {
  const name = (v.name || '').toLowerCase();
  const lang = (v.lang || '').replace('_', '-');
  if (NOVELTY_KEYWORDS.some((k) => name.includes(k))) return -1000;

  let score = 0;
  if (/natural|neural/.test(name)) score += 100;
  if (/premium/.test(name)) score += 90;
  if (/siri/.test(name)) score += 80;
  if (/enhanced/.test(name)) score += 75;
  if (/^google\b/.test(name)) score += 60;
  // Good-quality Apple voices that are often installed by default on iPad/Mac.
  if (
    /\b(samantha|ava|allison|susan|zoe|evan|nathan|tom|karen|daniel|moira|serena|kate|oliver|tessa|fiona|lee)\b/.test(
      name,
    )
  ) {
    score += 30;
  }
  if (/compact/.test(name)) score -= 30;
  if (ROBOTIC_VOICE_PATTERNS.some((re) => re.test(v.name || ''))) score -= 60;

  const exact = LOCALE_BONUS[lang];
  if (exact !== undefined) score += exact;
  else if (lang.toLowerCase().startsWith('en')) score += 2;
  else score -= 200; // non-English voice

  if (v.default) score += 5;
  return score;
}

/**
 * Selects the most natural-sounding English voice available on this device.
 * Kept under the old name for compatibility.
 */
function selectNeutralVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  const english = voices.filter((v) => /^en([-_]|$)/i.test(v.lang || ''));
  if (english.length === 0) return voices[0] ?? null;
  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -Infinity;
  for (const v of english) {
    const sc = scoreVoiceNaturalness(v);
    if (sc > bestScore) {
      best = v;
      bestScore = sc;
    }
  }
  return best ?? english[0] ?? null;
}

/**
 * Splits text into sentences so each is spoken as its own utterance. Short
 * utterances sound more natural (prosody resets at each full stop), avoid the
 * Chrome bug that cuts speech off after ~15 s, and let captions follow along.
 */
export function splitIntoSentences(text: string): string[] {
  const parts = text
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'“])/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
  // A single sentence is returned untouched (exact text, whitespace included).
  return parts.length > 1 ? parts : [text];
}

/** Pause between sentences (ms) — a natural breath. */
const SENTENCE_PAUSE_MS = 280;

// ─── SpeechSystem Implementation ────────────────────────────────────────────

export class SpeechSystem implements ISpeechSystem {
  private _volume: number = 1.0;
  private _muted: boolean = false;
  private _currentCaption: string | null = null;
  private _captionListeners: CaptionChangeCallback[] = [];
  private _selectedVoice: SpeechSynthesisVoice | null = null;
  private _voiceLoaded: boolean = false;
  private _currentUtterance: SpeechSynthesisUtterance | null = null;
  /** Incremented by cancel(); a running multi-sentence speak() stops when it changes. */
  private _generation = 0;
  private _primed = false;

  constructor() {
    this._initVoice();
  }

  /**
   * Initialize voice selection. Voices may load asynchronously in some browsers.
   */
  private _initVoice(): void {
    if (!this.isAvailable()) return;

    const synth = window.speechSynthesis;
    const voices = synth.getVoices();
    if (voices.length > 0) {
      this._selectedVoice = selectNeutralVoice(voices);
      this._voiceLoaded = true;
    }
    if (typeof synth.addEventListener === 'function') {
      // Voices load asynchronously (Chrome), and Edge's online "Natural" voices
      // arrive in a later batch — re-pick the best voice every time the list changes.
      synth.addEventListener('voiceschanged', () => {
        const loadedVoices = synth.getVoices();
        if (loadedVoices.length > 0) {
          this._selectedVoice = selectNeutralVoice(loadedVoices);
          this._voiceLoaded = true;
        }
      });
    }
  }

  /**
   * Speak the given text with optional configuration.
   * Returns a promise that resolves when speech completes.
   * Falls back to caption-only mode if speech synthesis is unavailable.
   * Implements retry logic: retry once on failure, then fall back to text-only.
   */
  async speak(text: string, options?: SpeechOptions): Promise<void> {
    // If speech synthesis is not available, use caption-only fallback
    if (!this.isAvailable()) {
      return this._captionOnlyFallback(text, options);
    }

    // If muted, use caption-only fallback
    if (this._muted) {
      return this._captionOnlyFallback(text, options);
    }

    // Late voice load: pick now if the list arrived after construction.
    if (!this._voiceLoaded) {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        this._selectedVoice = selectNeutralVoice(voices);
        this._voiceLoaded = true;
      }
    }

    const sentences = splitIntoSentences(text);
    const generation = this._generation;
    let started = false;
    const onStart = () => {
      if (!started) {
        started = true;
        options?.onStart?.();
      }
    };

    for (let i = 0; i < sentences.length; i++) {
      if (generation !== this._generation) break; // cancelled mid-way
      const sentence = sentences[i]!;
      const isLast = i === sentences.length - 1;
      const chunkOptions: SpeechOptions = { ...options, onStart, onEnd: undefined };
      // The caption shows the full text for the whole speak() call (one set,
      // one clear), while the audio is delivered sentence by sentence.
      try {
        await this._attemptSpeak(sentence, chunkOptions, text, isLast);
      } catch (_firstError) {
        // Retry once on failure
        try {
          await this._attemptSpeak(sentence, chunkOptions, text, isLast);
        } catch (_retryError) {
          // Both attempts failed - fall back to caption-only for this sentence
          await this._captionOnlyFallback(sentence, chunkOptions, text, isLast);
        }
      }
      if (i < sentences.length - 1 && generation === this._generation) {
        await new Promise((r) => setTimeout(r, SENTENCE_PAUSE_MS));
      }
    }
    if (this._currentCaption !== null && generation === this._generation) {
      this._setCaption(null);
    }
    options?.onEnd?.();
  }

  /**
   * Unlocks speech on browsers that only allow it after a user gesture
   * (iPad / iPhone Safari). Call synchronously inside a tap handler before any
   * later, non-gesture speak() — e.g. on the Start button.
   */
  prime(): void {
    if (this._primed || !this.isAvailable()) return;
    this._primed = true;
    try {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      if (this._selectedVoice) u.voice = this._selectedVoice;
      window.speechSynthesis.speak(u);
    } catch {
      // Non-fatal: speech simply stays caption-only until the next gesture.
    }
  }

  /** Name of the voice that will be used (for diagnostics / UI). */
  getVoiceName(): string | null {
    return this._selectedVoice?.name ?? null;
  }

  /**
   * Attempt to speak using Web Speech API.
   * Rejects the promise on error.
   */
  private _attemptSpeak(
    text: string,
    options?: SpeechOptions,
    caption: string = text,
    clearOnEnd: boolean = true,
  ): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const utterance = new SpeechSynthesisUtterance(text);
      this._currentUtterance = utterance;

      // Set voice
      if (this._selectedVoice) {
        utterance.voice = this._selectedVoice;
      }

      // Map WPM to rate
      const wpm = options?.rate ?? DEFAULT_WPM;
      utterance.rate = wpmToRate(wpm);

      // Set volume
      utterance.volume = options?.volume ?? this._volume;

      // Synchronized caption events
      utterance.onstart = () => {
        if (this._currentCaption !== caption) this._setCaption(caption);
        options?.onStart?.();
      };

      utterance.onend = () => {
        if (clearOnEnd) this._setCaption(null);
        this._currentUtterance = null;
        options?.onEnd?.();
        resolve();
      };

      utterance.onerror = (event) => {
        // 'canceled' is not a real failure - it happens when cancel() is called
        if (event.error === 'canceled') {
          this._setCaption(null);
          this._currentUtterance = null;
          resolve();
          return;
        }
        this._setCaption(null);
        this._currentUtterance = null;
        options?.onError?.(event);
        reject(event);
      };

      window.speechSynthesis.speak(utterance);
    });
  }

  /**
   * Caption-only fallback when speech is unavailable or has failed.
   * Shows the caption for a calculated duration based on WPM, then clears it.
   */
  private _captionOnlyFallback(
    text: string,
    options?: SpeechOptions,
    caption: string = text,
    clearOnEnd: boolean = true,
  ): Promise<void> {
    return new Promise<void>((resolve) => {
      const wpm = options?.rate ?? DEFAULT_WPM;
      const duration = estimateCaptionDurationMs(text, wpm);

      if (this._currentCaption !== caption) this._setCaption(caption);
      options?.onStart?.();

      setTimeout(() => {
        if (clearOnEnd) this._setCaption(null);
        options?.onEnd?.();
        resolve();
      }, duration);
    });
  }

  /**
   * Cancel any ongoing speech.
   */
  cancel(): void {
    this._generation++;
    if (this.isAvailable()) {
      window.speechSynthesis.cancel();
    }
    this._setCaption(null);
    this._currentUtterance = null;
  }

  /**
   * Set the volume for subsequent speech (0.0 - 1.0).
   */
  setVolume(volume: number): void {
    this._volume = Math.max(0, Math.min(1, volume));
  }

  /**
   * Set the muted state.
   */
  setMuted(muted: boolean): void {
    this._muted = muted;
    if (muted) {
      this.cancel();
    }
  }

  /**
   * Returns whether audio is currently muted.
   */
  isMuted(): boolean {
    return this._muted;
  }

  /**
   * Returns whether the Web Speech API is available in the current browser.
   */
  isAvailable(): boolean {
    return typeof window !== 'undefined' &&
      typeof window.speechSynthesis !== 'undefined' &&
      window.speechSynthesis !== null &&
      typeof SpeechSynthesisUtterance !== 'undefined';
  }

  /**
   * Returns the current caption text, or null if no caption is active.
   */
  getCurrentCaption(): string | null {
    return this._currentCaption;
  }

  /**
   * Register a callback for caption change events.
   */
  onCaptionChange(callback: CaptionChangeCallback): void {
    this._captionListeners.push(callback);
  }

  /**
   * Remove a caption listener registered with onCaptionChange().
   */
  offCaptionChange(callback: CaptionChangeCallback): void {
    this._captionListeners = this._captionListeners.filter((cb) => cb !== callback);
  }

  /**
   * Internal: update the current caption and notify listeners.
   */
  private _setCaption(caption: string | null): void {
    this._currentCaption = caption;
    for (const listener of this._captionListeners) {
      listener(caption);
    }
  }
}

// ─── Factory ─────────────────────────────────────────────────────────────────

/**
 * Creates a new SpeechSystem instance.
 */
export function createSpeechSystem(): SpeechSystem {
  return new SpeechSystem();
}
