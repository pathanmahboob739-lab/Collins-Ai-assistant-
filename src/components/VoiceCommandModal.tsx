import { useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, Mic, MicOff, Send, X } from "lucide-react";
import type { AssistantConfig, PhoneRule, VoiceCommandResult } from "../types";
import {
  getSpeechRecognitionCtor,
  stopAllPlayback,
  synthesizeAndPlay,
  type SpeechRecognitionLike,
} from "../lib/audio";
import { VoiceOrb } from "./VoiceOrb";

interface VoiceCommandModalProps {
  config: AssistantConfig;
  phoneRules: PhoneRule[];
  onExecuteCommand: (result: VoiceCommandResult) => void;
  onClose: () => void;
}

const EXAMPLE_COMMANDS = [
  "हिस्ट्री खोलो",
  "Turn off assistant",
  "Switch to Hindi",
  "AI chat kholo",
  "Incoming call test karo",
  "Search Delivery",
];

export function VoiceCommandModal({
  config,
  phoneRules,
  onExecuteCommand,
  onClose,
}: VoiceCommandModalProps) {
  const [commandText, setCommandText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [speechSupported] = useState(() => Boolean(getSpeechRecognitionCtor()));

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      recognitionRef.current = null;
      stopAllPlayback();
    };
  }, []);

  async function runCommand(rawText: string) {
    const text = rawText.trim();
    if (!text || isProcessing) return;
    setErrorMsg(null);
    setFeedback(null);
    setIsProcessing(true);

    try {
      const res = await fetch("/api/command/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript: text,
          language: config.defaultLanguage,
          contacts: phoneRules.map((r) => ({ id: r.id, name: r.name, phone: r.phone })),
        }),
      });
      const data = (await res.json()) as VoiceCommandResult & { error?: string };
      if (!res.ok || !data.action) {
        setErrorMsg(data.error || "Could not understand that command. Try again.");
        setIsProcessing(false);
        return;
      }

      setFeedback(
        data.fallbackUsed
          ? `${data.spokenConfirmation || "Done."} (Offline command mode)`
          : data.spokenConfirmation || "Done."
      );
      setIsProcessing(false);

      if (config.voiceOutputEnabled && data.spokenConfirmation) {
        void synthesizeAndPlay(
          data.spokenConfirmation,
          /[\u0900-\u097F]/.test(data.spokenConfirmation) ? "hi" : "en",
          config.voiceName
        );
      }

      onExecuteCommand(data);
      if (data.action !== "unknown") {
        window.setTimeout(() => onClose(), 850);
      }
    } catch (err) {
      setIsProcessing(false);
      setErrorMsg(err instanceof Error ? err.message : "Network error processing command.");
    }
  }

  function toggleListening() {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setErrorMsg("Voice recognition is unavailable in this browser. Type a command below.");
      return;
    }

    stopAllPlayback();
    setErrorMsg(null);
    setFeedback(null);

    try {
      const rec = new Ctor();
      rec.lang = config.defaultLanguage === "en" ? "en-IN" : "hi-IN";
      rec.continuous = false;
      rec.interimResults = true;

      let finalCaptured = "";
      rec.onresult = (event) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const piece = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalCaptured += piece + " ";
          } else {
            interim += piece;
          }
        }
        setCommandText((finalCaptured + interim).trim());
      };

      rec.onerror = (event) => {
        setIsListening(false);
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setErrorMsg("Microphone permission blocked. Allow mic on Home or type a command below.");
        } else if (event.error !== "no-speech" && event.error !== "aborted") {
          setErrorMsg(`Microphone error: ${event.error}.`);
        }
      };

      rec.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
        const captured = finalCaptured.trim();
        if (captured) {
          void runCommand(captured);
        }
      };

      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      setErrorMsg("Could not start microphone.");
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Voice Commands"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#03050F]/85 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[#0D132B] border border-indigo-400/25 shadow-2xl overflow-hidden">
        <div className="sm:hidden w-10 h-1.5 rounded-full bg-indigo-300/25 mx-auto mt-3" />

        <div className="flex items-center justify-between px-6 py-4 border-b border-indigo-400/10">
          <div>
            <h2 className="text-base font-bold text-white">Voice Commands</h2>
            <p className="text-xs text-[#8D99C2]">Control MAHBOOB AI in Hindi or English</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close voice commands"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#9FAAD0] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex flex-col items-center text-center gap-3">
            <VoiceOrb
              state={isListening ? "listening" : isProcessing ? "thinking" : "idle"}
              size="sm"
              onClick={toggleListening}
              ariaLabel="Tap to speak a voice command"
            />
            <p className="text-sm font-medium text-white">
              {isListening
                ? "Listening... speak a command"
                : isProcessing
                  ? "Understanding command..."
                  : "Tap the orb and speak in Hindi or English"}
            </p>
            <button
              type="button"
              disabled={!speechSupported || isProcessing}
              onClick={toggleListening}
              className={`inline-flex items-center gap-2 min-h-[42px] px-5 rounded-full text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                isListening
                  ? "bg-blue-500 text-white"
                  : "bg-[#151E42] hover:bg-[#1E2B5E] border border-indigo-300/20 text-white"
              }`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-blue-300" />}
              <span>{isListening ? "Stop Listening" : "Speak Command"}</span>
            </button>
          </div>

          {feedback && (
            <div className="p-3 rounded-xl bg-blue-500/15 border border-blue-400/30 text-xs text-blue-100 text-center">
              {feedback}
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 flex items-start gap-2 text-xs text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runCommand(commandText);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              disabled={isProcessing}
              value={commandText}
              onChange={(e) => setCommandText(e.target.value)}
              placeholder='Try: "Rahul ko call karo" or "Open history"'
              className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm text-white placeholder:text-[#68759F] focus:outline-none focus:border-blue-400"
            />
            <button
              type="submit"
              disabled={isProcessing || !commandText.trim()}
              aria-label="Run command"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-gradient-to-r from-blue-500 to-violet-500 text-white flex items-center justify-center disabled:opacity-40 cursor-pointer shrink-0"
            >
              {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {EXAMPLE_COMMANDS.map((cmd) => (
              <button
                key={cmd}
                type="button"
                disabled={isProcessing}
                onClick={() => void runCommand(cmd)}
                className="min-h-[34px] px-3 rounded-lg bg-[#151E42] hover:bg-[#1D2856] border border-indigo-300/15 text-[11px] font-medium text-indigo-100 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {cmd}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
