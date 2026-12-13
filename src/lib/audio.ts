import type { GeminiVoiceName } from "../types";

export interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly 0: {
    readonly transcript: string;
  };
}

export interface SpeechRecognitionEventLike {
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
  readonly resultIndex: number;
}

export interface SpeechRecognitionErrorEventLike {
  readonly error: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

let activeAudioEl: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let ttsCooldownUntil = 0;

export function getTtsCooldownRemaining(): number {
  return Math.max(0, Math.ceil((ttsCooldownUntil - Date.now()) / 1000));
}

function pickBestVoice(targetLang: "hi-IN" | "en-IN"): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const exact = voices.filter((v) => v.lang.toLowerCase() === targetLang.toLowerCase());
  const prefix = voices.filter((v) => v.lang.toLowerCase().startsWith(targetLang.slice(0, 2)));
  const candidates = exact.length > 0 ? exact : prefix;
  if (!candidates.length) return null;

  // Prefer natural/Google/Microsoft voices when available on Android/Chrome/Desktop
  const natural = candidates.find((v) => /google|natural|neural|microsoft|samantha|lekha|veena/i.test(v.name));
  return natural || candidates[0];
}

export function stopAllPlayback(): void {
  if (activeAudioEl) {
    activeAudioEl.pause();
    activeAudioEl.currentTime = 0;
    activeAudioEl = null;
  }
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
    activeObjectUrl = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

export function playBase64Wav(base64: string): Promise<void> {
  return new Promise((resolve, reject) => {
    stopAllPlayback();
    try {
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: "audio/wav" });
      const url = URL.createObjectURL(blob);
      activeObjectUrl = url;

      const audio = new Audio(url);
      activeAudioEl = audio;
      audio.onended = () => {
        if (activeObjectUrl === url) {
          URL.revokeObjectURL(url);
          activeObjectUrl = null;
        }
        if (activeAudioEl === audio) activeAudioEl = null;
        resolve();
      };
      audio.onerror = () => {
        if (activeObjectUrl === url) {
          URL.revokeObjectURL(url);
          activeObjectUrl = null;
        }
        if (activeAudioEl === audio) activeAudioEl = null;
        reject(new Error("Audio playback failed in browser."));
      };
      audio.play().catch(reject);
    } catch (err) {
      reject(err);
    }
  });
}

export function speakBrowserFallback(text: string, language: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      resolve();
      return;
    }
    stopAllPlayback();
    const utterance = new SpeechSynthesisUtterance(text);
    const hasDevanagari = /[\u0900-\u097F]/.test(text);
    const targetLang: "hi-IN" | "en-IN" =
      language === "hi" || hasDevanagari ? "hi-IN" : "en-IN";
    utterance.lang = targetLang;
    const chosenVoice = pickBestVoice(targetLang);
    if (chosenVoice) {
      utterance.voice = chosenVoice;
    }
    utterance.rate = targetLang === "hi-IN" ? 0.96 : 1.0;
    utterance.pitch = 1.0;
    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();
    window.speechSynthesis.speak(utterance);
  });
}

export async function synthesizeAndPlay(
  text: string,
  language: string,
  voiceName: GeminiVoiceName,
  onStart?: () => void,
  onEnd?: () => void
): Promise<{
  engine: "gemini-tts" | "browser-fallback";
  error?: string;
  quotaCooldown?: boolean;
  retryAfterSec?: number;
}> {
  const remaining = getTtsCooldownRemaining();
  if (remaining > 0) {
    onStart?.();
    await speakBrowserFallback(text, language);
    onEnd?.();
    return {
      engine: "browser-fallback",
      quotaCooldown: true,
      retryAfterSec: remaining,
      error: `Voice TTS cooldown (${remaining}s) — using device Hindi/English voice.`,
    };
  }

  try {
    const res = await fetch("/api/call/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, language, voiceName }),
    });
    const data = (await res.json()) as {
      audioBase64?: string;
      error?: string;
      retryAfterSec?: number;
    };
    if (!res.ok || !data.audioBase64) {
      const isLimited = res.status === 429 || res.status === 503;
      if (isLimited) {
        const waitSec = data.retryAfterSec && data.retryAfterSec > 0 ? data.retryAfterSec : 20;
        ttsCooldownUntil = Math.max(ttsCooldownUntil, Date.now() + waitSec * 1000);
      }
      onStart?.();
      await speakBrowserFallback(text, language);
      onEnd?.();
      return {
        engine: "browser-fallback",
        quotaCooldown: isLimited,
        retryAfterSec: data.retryAfterSec,
        error: data.error,
      };
    }
    onStart?.();
    await playBase64Wav(data.audioBase64);
    onEnd?.();
    return { engine: "gemini-tts" };
  } catch (err) {
    onStart?.();
    await speakBrowserFallback(text, language);
    onEnd?.();
    return {
      engine: "browser-fallback",
      error: err instanceof Error ? err.message : "Voice playback fallback used.",
    };
  }
}
