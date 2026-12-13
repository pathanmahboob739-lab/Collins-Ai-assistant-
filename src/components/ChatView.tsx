import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  Mic,
  MicOff,
  Send,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { AssistantConfig, ChatMessage, LanguageMode } from "../types";
import {
  getSpeechRecognitionCtor,
  stopAllPlayback,
  synthesizeAndPlay,
  type SpeechRecognitionLike,
} from "../lib/audio";
import { VoiceOrb } from "./VoiceOrb";

interface ChatViewProps {
  config: AssistantConfig;
  messages: ChatMessage[];
  initialPrompt?: string | null;
  onConsumeInitialPrompt?: () => void;
  onUpdateMessages: (next: ChatMessage[]) => void;
  onUpdateConfig: (partial: Partial<AssistantConfig>) => void;
}

const STARTER_PROMPTS = [
  {
    label: "कॉल बैक मैसेज लिखो (HI)",
    text: "किसी क्लाइंट को भेजने के लिए विनम्र हिंदी और इंग्लिश कॉल-बैक मैसेज लिखो।",
  },
  {
    label: "AI परिचय कैसे दे? (HI)",
    text: "फोन कॉल पर AI असिस्टेंट को अपनी पहचान हिंदी में विनम्र तरीके से कैसे बतानी चाहिए?",
  },
  {
    label: "Daily plan (EN)",
    text: "Create a simple 5-step daily focus checklist for managing busy phone calls.",
  },
  {
    label: "Android tips (EN)",
    text: "How can I make an Android calling app work reliably on Samsung and Xiaomi phones?",
  },
];

export function ChatView({
  config,
  messages,
  initialPrompt,
  onConsumeInitialPrompt,
  onUpdateMessages,
  onUpdateConfig,
}: ChatViewProps) {
  const [chatLang, setChatLang] = useState<LanguageMode>(config.defaultLanguage);
  const [input, setInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryAfterSec, setRetryAfterSec] = useState(0);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [speechSupported] = useState(() => Boolean(getSpeechRecognitionCtor()));

  const endRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const messagesRef = useRef<ChatMessage[]>(messages);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isThinking]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      recognitionRef.current = null;
      stopAllPlayback();
    };
  }, []);

  useEffect(() => {
    if (retryAfterSec <= 0) return;
    const timer = window.setInterval(() => {
      setRetryAfterSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryAfterSec]);

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim()) {
      const prompt = initialPrompt.trim();
      onConsumeInitialPrompt?.();
      void sendMessage(prompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);

  async function speakReply(text: string, lang: string) {
    if (!config.voiceOutputEnabled) return;
    await synthesizeAndPlay(
      text,
      lang,
      config.voiceName,
      () => setIsSpeaking(true),
      () => setIsSpeaking(false)
    );
  }

  async function sendMessage(rawText: string, options: { isRetry?: boolean } = {}) {
    const text = rawText.trim();
    if (!text || isThinking) return;
    setErrorMsg(null);
    setLastFailedPrompt(null);
    if (!options.isRetry) {
      setInput("");
    }
    stopAllPlayback();
    setIsSpeaking(false);

    const prior = options.isRetry
      ? messagesRef.current.slice(0, -1)
      : messagesRef.current;
    const updated = options.isRetry
      ? messagesRef.current
      : [
          ...prior,
          {
            id: crypto.randomUUID(),
            role: "user" as const,
            text,
            timestamp: new Date().toISOString(),
          },
        ];
    if (!options.isRetry) {
      messagesRef.current = updated;
      onUpdateMessages(updated);
    }
    setIsThinking(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          language: chatLang,
          ownerName: config.ownerName,
          history: prior.slice(-12).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        detectedLanguage?: "en" | "hi" | "bilingual";
        error?: string;
        retryAfterSec?: number;
      };

      if (!res.ok || !data.reply) {
        setErrorMsg(data.error || "Could not get a response from MAHBOOB AI.");
        setLastFailedPrompt(text);
        if (typeof data.retryAfterSec === "number" && data.retryAfterSec > 0) {
          setRetryAfterSec(data.retryAfterSec);
        }
        setIsThinking(false);
        return;
      }
      setRetryAfterSec(0);

      const aiMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        text: data.reply,
        timestamp: new Date().toISOString(),
        detectedLanguage: data.detectedLanguage || "en",
      };
      const withReply = [...updated, aiMsg];
      messagesRef.current = withReply;
      onUpdateMessages(withReply);
      setIsThinking(false);
      await speakReply(data.reply, data.detectedLanguage || chatLang);
    } catch (err) {
      setIsThinking(false);
      setErrorMsg(err instanceof Error ? err.message : "Network error sending chat message.");
    }
  }

  function toggleVoiceInput() {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setErrorMsg("Voice input is not supported in this browser. Type your question below.");
      return;
    }

    stopAllPlayback();
    setIsSpeaking(false);
    setErrorMsg(null);

    try {
      const rec = new Ctor();
      rec.lang = chatLang === "en" ? "en-IN" : "hi-IN";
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
        setInput((finalCaptured + interim).trim());
      };
      rec.onerror = (event) => {
        setIsListening(false);
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setErrorMsg("Microphone permission blocked. Allow mic on Home or type your question.");
        } else if (event.error !== "no-speech" && event.error !== "aborted") {
          setErrorMsg(`Microphone error: ${event.error}.`);
        }
      };
      rec.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
        const captured = finalCaptured.trim();
        if (captured) {
          void sendMessage(captured);
        }
      };

      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      setErrorMsg("Could not start microphone listening.");
    }
  }

  async function copyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard blocked
    }
  }

  return (
    <div className="space-y-5 pb-6 flex flex-col min-h-[calc(100vh-140px)]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            AI Chat &amp; Voice Assistant
          </h1>
          <p className="text-sm text-[#9FAAD0] mt-1">
            Ask any question by voice or text in Hindi or English — powered by Gemini.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#0D132B] border border-indigo-400/15">
            {(
              [
                { id: "hi", label: "हिन्दी" },
                { id: "auto", label: "Auto" },
                { id: "en", label: "EN" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setChatLang(opt.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  chatLang === opt.id
                    ? "bg-gradient-to-r from-blue-500 to-violet-500 text-white"
                    : "text-[#9FAAD0] hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onUpdateConfig({ voiceOutputEnabled: !config.voiceOutputEnabled })}
            aria-label={config.voiceOutputEnabled ? "Mute AI voice replies" : "Enable AI voice replies"}
            className="min-h-[42px] min-w-[42px] rounded-xl bg-[#0D132B] border border-indigo-400/15 flex items-center justify-center text-[#D5DDF5] cursor-pointer"
          >
            {config.voiceOutputEnabled ? (
              <Volume2 className="w-4 h-4 text-blue-300" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#7D8AB4]" />
            )}
          </button>

          {messages.length > 0 && (
            confirmClear ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    onUpdateMessages([]);
                    setConfirmClear(false);
                  }}
                  className="min-h-[42px] px-3 rounded-xl bg-rose-500/20 text-rose-200 border border-rose-400/30 text-xs font-medium cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[42px] px-2 text-xs text-[#9FAAD0] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                aria-label="Clear chat history"
                className="min-h-[42px] min-w-[42px] rounded-xl bg-[#0D132B] hover:bg-rose-500/15 border border-indigo-400/15 flex items-center justify-center text-[#9FAAD0] hover:text-rose-200 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )
          )}
        </div>
      </div>

      {/* Chat container */}
      <section className="flex-1 flex flex-col rounded-3xl bg-[#0D132B] border border-indigo-400/20 overflow-hidden min-h-[460px] max-h-[680px]">
        {errorMsg && (
          <div className="mx-4 mt-4 p-3 rounded-xl bg-amber-500/15 border border-amber-400/30 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-100">
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
              <span>
                {errorMsg}
                {retryAfterSec > 0 ? ` (${retryAfterSec}s)` : ""}
              </span>
            </div>
            {lastFailedPrompt && (
              <button
                type="button"
                disabled={retryAfterSec > 0 || isThinking}
                onClick={() => void sendMessage(lastFailedPrompt, { isRetry: true })}
                className="min-h-[32px] px-3 rounded-lg bg-amber-500/25 hover:bg-amber-500/35 text-amber-50 font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {retryAfterSec > 0 ? `Wait ${retryAfterSec}s` : "Retry"}
              </button>
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {messages.length === 0 && !isThinking ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-6 space-y-5">
              <VoiceOrb
                state={isListening ? "listening" : isSpeaking ? "speaking" : "idle"}
                size="sm"
                onClick={toggleVoiceInput}
                ariaLabel="Tap to speak to MAHBOOB AI"
              />
              <div className="space-y-1 max-w-md">
                <h2 className="text-lg font-semibold text-white">
                  Namaste {config.ownerName || ""}! How can I help?
                </h2>
                <p className="text-xs text-[#9FAAD0]">
                  Ask anything in Hindi or English by tapping the orb or typing below. Chats are stored locally on your device.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-xl">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => void sendMessage(item.text)}
                    className="text-left p-3.5 rounded-2xl bg-[#070B1D] hover:bg-[#131C40] border border-indigo-400/15 transition-colors cursor-pointer"
                  >
                    <p className="text-xs font-semibold text-blue-300">{item.label}</p>
                    <p className="text-xs text-[#B6C0E0] mt-1 line-clamp-2">{item.text}</p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isAI = msg.role === "assistant";
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isAI ? "items-start" : "items-end"}`}
                >
                  <div
                    className={`max-w-[90%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      isAI
                        ? "bg-[#151D3F] border border-indigo-300/15 text-[#F1F5FF]"
                        : "bg-gradient-to-r from-blue-600/85 to-violet-600/85 text-white"
                    }`}
                  >
                    {msg.text}
                  </div>
                  <div className="mt-1.5 flex items-center gap-3 px-1 text-[11px] text-[#7D8AB4]">
                    <span>{isAI ? "MAHBOOB AI" : "You"}</span>
                    {isAI && (
                      <>
                        <button
                          type="button"
                          onClick={() => void speakReply(msg.text, msg.detectedLanguage || chatLang)}
                          className="inline-flex items-center gap-1 text-blue-300 hover:text-blue-200 cursor-pointer"
                        >
                          <Volume2 className="w-3 h-3" />
                          <span>Listen</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void copyText(msg.id, msg.text)}
                          className="inline-flex items-center gap-1 text-[#9FAAD0] hover:text-white cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <Check className="w-3 h-3 text-blue-300" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedId === msg.id ? "Copied" : "Copy"}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {isThinking && (
            <div className="flex items-center gap-2 text-xs text-blue-300 px-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>MAHBOOB AI is thinking...</span>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Input bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="p-4 border-t border-indigo-400/10 bg-[#090E23] flex items-center gap-2"
        >
          <button
            type="button"
            disabled={!speechSupported || isThinking}
            onClick={toggleVoiceInput}
            aria-label={isListening ? "Stop voice input" : "Speak question"}
            className={`min-h-[46px] min-w-[46px] rounded-xl flex items-center justify-center transition-all cursor-pointer disabled:opacity-45 shrink-0 ${
              isListening
                ? "bg-blue-500 text-white shadow-[0_0_20px_-4px_rgba(59,130,246,0.9)]"
                : "bg-[#151E42] hover:bg-[#1E2B5E] border border-indigo-300/20 text-blue-200"
            }`}
          >
            {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          <input
            type="text"
            disabled={isThinking}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isListening
                ? "Listening... speak in Hindi or English"
                : "Ask anything in Hindi or English..."
            }
            className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#0D132B] border border-indigo-400/20 text-sm text-white placeholder:text-[#68759F] focus:outline-none focus:border-blue-400 disabled:opacity-50"
          />

          <button
            type="submit"
            disabled={isThinking || !input.trim()}
            aria-label="Send message"
            className="min-h-[46px] min-w-[46px] rounded-xl bg-gradient-to-r from-blue-500 to-violet-500 hover:from-blue-400 hover:to-violet-400 text-white flex items-center justify-center transition-colors disabled:opacity-40 cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </section>
    </div>
  );
}
