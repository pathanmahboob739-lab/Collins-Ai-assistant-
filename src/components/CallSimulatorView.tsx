import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  MessageCircle,
  Mic,
  MicOff,
  Phone,
  PhoneIncoming,
  PhoneOff,
  Send,
  ShieldCheck,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  LANGUAGE_LABELS,
  type AssistantConfig,
  type CallMessage,
  type CallRecord,
  type LanguageMode,
  type PhoneRule,
} from "../types";
import {
  getSpeechRecognitionCtor,
  stopAllPlayback,
  synthesizeAndPlay,
  type SpeechRecognitionLike,
} from "../lib/audio";
import {
  buildFallbackWhatsAppReport,
  buildPlainTextTranscript,
  buildWhatsAppDraftUrl,
  downloadTextFile,
  formatDuration,
  isValidWhatsAppNumber,
  maskPhone,
} from "../lib/storage";
import { IncomingCallOverlay } from "./IncomingCallOverlay";
import { ToggleSwitch } from "./ToggleSwitch";
import { VoiceOrb, type OrbState } from "./VoiceOrb";

interface CallSimulatorViewProps {
  config: AssistantConfig;
  phoneRules: PhoneRule[];
  preselectedRule?: PhoneRule | null;
  autoRingIncoming?: boolean;
  onConsumeAutoRing?: () => void;
  onUpdateConfig: (partial: Partial<AssistantConfig>) => void;
  onSaveCallRecord: (record: CallRecord) => void;
  onOpenAndroidGuide: () => void;
  onOpenWhatsAppSettings: () => void;
}

const SAMPLE_CALLER_PROMPTS: Array<{ label: string; text: string; lang: "en" | "hi" }> = [
  {
    label: "मीटिंग समय (HI)",
    text: "नमस्ते, मुझे कल की मीटिंग का समय पूछना था। क्या वे अभी बात कर सकते हैं?",
    lang: "hi",
  },
  {
    label: "पार्सल डिलीवरी (HI)",
    text: "भैया मैं गेट पर खड़ा हूँ, पार्सल कहाँ देना है?",
    lang: "hi",
  },
  {
    label: "ज़रूरी कॉल (HI)",
    text: "मेरा नाम राहुल है, एक ज़रूरी काम है। कृपया उन्हें जल्दी कॉल बैक करने के लिए बोल दें।",
    lang: "hi",
  },
  {
    label: "Parcel Delivery (EN)",
    text: "Hi, I am calling about a parcel delivery waiting at the main gate.",
    lang: "en",
  },
];

export function CallSimulatorView({
  config,
  phoneRules,
  preselectedRule,
  autoRingIncoming = false,
  onConsumeAutoRing,
  onUpdateConfig,
  onSaveCallRecord,
  onOpenAndroidGuide,
  onOpenWhatsAppSettings,
}: CallSimulatorViewProps) {
  const [selectedRuleId, setSelectedRuleId] = useState<string>(preselectedRule?.id || "custom");
  const [callerName, setCallerName] = useState<string>(preselectedRule?.name || "Unknown Caller");
  const [callerPhone, setCallerPhone] = useState<string>(
    preselectedRule?.phone || "+91 98200 12345"
  );
  const [callLanguage, setCallLanguage] = useState<LanguageMode>(
    preselectedRule?.preferredLanguage || config.defaultLanguage
  );

  const [showIncomingRing, setShowIncomingRing] = useState(false);
  const [inCall, setInCall] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [callStartedAt, setCallStartedAt] = useState<string | null>(null);
  const [messages, setMessages] = useState<CallMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [isThinking, setIsThinking] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isSavingSummary, setIsSavingSummary] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [fallbackBanner, setFallbackBanner] = useState<string | null>(null);
  const [aiPaused, setAiPaused] = useState(false);
  const [lastCompletedRecord, setLastCompletedRecord] = useState<CallRecord | null>(null);
  const [editableReport, setEditableReport] = useState("");
  const [copiedReport, setCopiedReport] = useState(false);
  const [speechSupported] = useState(() => Boolean(getSpeechRecognitionCtor()));
  const [micPermission, setMicPermission] = useState<"unknown" | "granted" | "denied" | "prompt">(
    "unknown"
  );

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const inCallRef = useRef(false);
  const handsFreeRef = useRef(config.handsFreeListening);
  const isThinkingRef = useRef(false);
  const callLanguageRef = useRef(callLanguage);
  const messagesRef = useRef<CallMessage[]>(messages);

  useEffect(() => {
    inCallRef.current = inCall;
  }, [inCall]);

  useEffect(() => {
    handsFreeRef.current = config.handsFreeListening;
  }, [config.handsFreeListening]);

  useEffect(() => {
    isThinkingRef.current = isThinking;
  }, [isThinking]);

  useEffect(() => {
    callLanguageRef.current = callLanguage;
  }, [callLanguage]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const activeRule = phoneRules.find((r) => r.id === selectedRuleId) || null;

  useEffect(() => {
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "microphone" as PermissionName })
        .then((status) => {
          setMicPermission(status.state);
          status.onchange = () => setMicPermission(status.state);
        })
        .catch(() => {
          setMicPermission("unknown");
        });
    }
  }, []);

  useEffect(() => {
    if (preselectedRule) {
      setSelectedRuleId(preselectedRule.id);
      setCallerName(preselectedRule.name);
      setCallerPhone(preselectedRule.phone);
      setCallLanguage(preselectedRule.preferredLanguage);
    }
  }, [preselectedRule]);

  useEffect(() => {
    if (autoRingIncoming && !inCall) {
      setShowIncomingRing(true);
      onConsumeAutoRing?.();
    }
  }, [autoRingIncoming, inCall, onConsumeAutoRing]);

  useEffect(() => {
    if (!inCall) return;
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [inCall]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isThinking]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      stopAllPlayback();
    };
  }, []);

  function handleSelectRule(id: string) {
    setSelectedRuleId(id);
    if (id === "custom") {
      setCallerName("Unknown Caller");
      setCallerPhone("+91 98200 12345");
      setCallLanguage(config.defaultLanguage);
      return;
    }
    const found = phoneRules.find((r) => r.id === id);
    if (found) {
      setCallerName(found.name);
      setCallerPhone(found.phone);
      setCallLanguage(found.preferredLanguage);
    }
  }

  function startListeningOnce() {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || !inCallRef.current || isThinkingRef.current) return;

    stopAllPlayback();
    setIsSpeaking(false);

    try {
      const rec = new Ctor();
      // Default to hi-IN in auto mode as well so Hindi callers are understood accurately
      rec.lang = callLanguageRef.current === "en" ? "en-IN" : "hi-IN";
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
        setInputText((finalCaptured + interim).trim());
      };

      rec.onerror = (event) => {
        setIsListening(false);
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setMicPermission("denied");
          setErrorMsg("Microphone permission denied. Allow mic access or type caller messages below.");
        } else if (event.error !== "no-speech" && event.error !== "aborted") {
          setErrorMsg(`Microphone error: ${event.error}. You can type the caller message instead.`);
        }
      };

      rec.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
        const captured = finalCaptured.trim();
        if (captured && inCallRef.current) {
          void sendCallerTurn(captured);
        }
      };

      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      recognitionRef.current = null;
    }
  }

  async function speakText(text: string, lang: string, allowAutoListen = false) {
    if (config.voiceOutputEnabled) {
      setVoiceNote(null);
      const result = await synthesizeAndPlay(
        text,
        lang,
        config.voiceName,
        () => setIsSpeaking(true),
        () => setIsSpeaking(false)
      );
      if (result.engine === "browser-fallback") {
        setVoiceNote(
          result.quotaCooldown && result.retryAfterSec
            ? `Using device Hindi/English voice (TTS cooldown ${result.retryAfterSec}s).`
            : "Using device Hindi/English voice playback."
        );
      }
    }

    if (
      allowAutoListen &&
      handsFreeRef.current &&
      inCallRef.current &&
      speechSupported &&
      micPermission !== "denied"
    ) {
      window.setTimeout(() => {
        if (inCallRef.current && !isThinkingRef.current && !recognitionRef.current) {
          startListeningOnce();
        }
      }, 300);
    }
  }

  async function checkMicPermissionInteractive() {
    setErrorMsg(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMsg("Browser microphone API is unavailable here. Use text input to test.");
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setMicPermission("granted");
    } catch (err) {
      const name = (err as { name?: string })?.name || "";
      setMicPermission("denied");
      if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setErrorMsg("No microphone found on this device. You can type caller messages below.");
      } else {
        setErrorMsg(
          "Microphone permission was blocked. On Android Chrome, tap the address-bar tune/lock icon → Permissions → Microphone → Allow, or open the shared app link directly in Chrome."
        );
      }
    }
  }

  async function startCall() {
    setShowIncomingRing(false);
    setErrorMsg(null);
    setFallbackBanner(null);
    setAiPaused(false);
    setLastCompletedRecord(null);
    setEditableReport("");
    setVoiceNote(null);
    setMessages([]);
    setElapsedSec(0);
    const started = new Date().toISOString();
    setCallStartedAt(started);
    setInCall(true);
    inCallRef.current = true;
    setIsThinking(true);
    isThinkingRef.current = true;

    try {
      const res = await fetch("/api/call/respond", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isGreeting: true,
          language: callLanguage,
          callerName: callerName.trim() || "Caller",
          history: [],
          config,
          contactRule: activeRule,
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        detectedLanguage?: "en" | "hi" | "bilingual";
        intent?: string;
        disclosureIncluded?: boolean;
        fallbackUsed?: boolean;
        fallbackReason?: string;
        error?: string;
      };

      if (!res.ok || !data.reply) {
        setErrorMsg(data.error || "Could not start the AI greeting. Check server logs or API key.");
        setIsThinking(false);
        isThinkingRef.current = false;
        return;
      }

      if (data.fallbackUsed) {
        setFallbackBanner(
          data.fallbackReason || "API quota limit active — backup Hindi/English assistant reply used."
        );
      }

      const assistantMsg: CallMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        text: data.reply,
        timestamp: new Date().toISOString(),
        detectedLanguage: data.detectedLanguage || "hi",
        intent: data.intent || "Greeting",
        disclosureIncluded: Boolean(data.disclosureIncluded),
        fallbackUsed: Boolean(data.fallbackUsed),
      };
      setMessages([assistantMsg]);
      messagesRef.current = [assistantMsg];
      setIsThinking(false);
      isThinkingRef.current = false;
      await speakText(data.reply, data.detectedLanguage || callLanguage, true);
    } catch (err) {
      setIsThinking(false);
      isThinkingRef.current = false;
      setErrorMsg(
        err instanceof Error ? err.message : "Network error connecting to AI call assistant."
      );
    }
  }

  async function sendCallerTurn(rawText: string) {
    const text = rawText.trim();
    if (!text || isThinkingRef.current) return;
    setErrorMsg(null);
    setInputText("");
    recognitionRef.current?.abort();
    setIsListening(false);
    stopAllPlayback();
    setIsSpeaking(false);

    const priorMessages = messagesRef.current;
    const callerMsg: CallMessage = {
      id: crypto.randomUUID(),
      role: "caller",
      text,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...priorMessages, callerMsg];
    setMessages(nextHistory);
    messagesRef.current = nextHistory;
    if (aiPaused) {
      return;
    }
    setIsThinking(true);
    isThinkingRef.current = true;

    try {
      const res = await fetch("/api/call/respond", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isGreeting: false,
          callerMessage: text,
          language: callLanguageRef.current,
          callerName: callerName.trim() || "Caller",
          history: priorMessages.map((m) => ({ role: m.role, text: m.text })),
          config,
          contactRule: activeRule,
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        detectedLanguage?: "en" | "hi" | "bilingual";
        intent?: string;
        fallbackUsed?: boolean;
        fallbackReason?: string;
        error?: string;
      };

      if (!res.ok || !data.reply) {
        setErrorMsg(data.error || "Failed to generate AI reply.");
        setIsThinking(false);
        isThinkingRef.current = false;
        return;
      }

      if (data.fallbackUsed) {
        setFallbackBanner(
          data.fallbackReason || "API quota limit active — backup Hindi/English assistant reply used."
        );
      } else {
        setFallbackBanner(null);
      }

      const assistantMsg: CallMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        text: data.reply,
        timestamp: new Date().toISOString(),
        detectedLanguage: data.detectedLanguage || "hi",
        intent: data.intent,
        fallbackUsed: Boolean(data.fallbackUsed),
      };
      const updated = [...nextHistory, assistantMsg];
      setMessages(updated);
      messagesRef.current = updated;
      setIsThinking(false);
      isThinkingRef.current = false;
      await speakText(data.reply, data.detectedLanguage || callLanguageRef.current, true);
    } catch (err) {
      setIsThinking(false);
      isThinkingRef.current = false;
      setErrorMsg(
        err instanceof Error ? err.message : "Network error sending message to AI assistant."
      );
    }
  }

  function toggleListening() {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    if (!speechSupported) {
      setErrorMsg("Microphone speech recognition is not supported in this browser. Use the text box below.");
      return;
    }

    setErrorMsg(null);
    startListeningOnce();
  }

  async function endCallAndSummarize() {
    recognitionRef.current?.abort();
    stopAllPlayback();
    setIsListening(false);
    setIsSpeaking(false);
    inCallRef.current = false;
    setInCall(false);

    const endedAt = new Date().toISOString();
    const transcriptToSave = messagesRef.current;
    const duration = elapsedSec;
    const startedAt = callStartedAt || endedAt;

    if (transcriptToSave.length === 0) return;

    setIsSavingSummary(true);
    setErrorMsg(null);

    let summary = "Simulated call completed with AI assistant.";
    let callerIntent = "General Inquiry";
    let actionItems: string[] = [];
    let urgent = false;
    let callbackSuggested = false;
    let whatsappReport = "";

    try {
      const res = await fetch("/api/call/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript: transcriptToSave.map((m) => ({ role: m.role, text: m.text })),
          callerName: callerName.trim() || "Caller",
          callerPhone: callerPhone.trim(),
          durationSec: duration,
          reportLanguage: config.whatsappReportLanguage,
          includeTranscript: config.whatsappIncludeTranscript,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          summary?: string;
          callerIntent?: string;
          actionItems?: string[];
          urgent?: boolean;
          callbackSuggested?: boolean;
          whatsappReport?: string;
        };
        if (data.summary) summary = data.summary;
        if (data.callerIntent) callerIntent = data.callerIntent;
        if (Array.isArray(data.actionItems)) actionItems = data.actionItems;
        urgent = Boolean(data.urgent);
        callbackSuggested = Boolean(data.callbackSuggested);
        if (typeof data.whatsappReport === "string") whatsappReport = data.whatsappReport.trim();
      }
    } catch {
      // Fall back to deterministic local report formatting below
    }

    const langs = Array.from(
      new Set(
        transcriptToSave
          .map((m) => m.detectedLanguage)
          .filter(Boolean)
          .map((l) => (l === "hi" ? "Hindi" : l === "bilingual" ? "EN / HI" : "English"))
      )
    );

    const baseRecord: CallRecord = {
      id: crypto.randomUUID(),
      callerName: callerName.trim() || "Caller",
      callerPhone: callerPhone.trim() || "Unknown",
      startedAt,
      endedAt,
      durationSec: duration,
      languageMode: callLanguage,
      detectedLanguages: langs.length > 0 ? langs : [LANGUAGE_LABELS[callLanguage]],
      summary,
      callerIntent,
      actionItems,
      urgent,
      callbackSuggested,
      disclosurePlayed: transcriptToSave.some((m) => m.disclosureIncluded),
      source: "prototype_simulator",
      messages: config.saveTranscripts ? transcriptToSave : [],
    };

    const finalReport =
      whatsappReport ||
      buildFallbackWhatsAppReport(
        { ...baseRecord, messages: transcriptToSave },
        config.whatsappReportLanguage,
        config.whatsappIncludeTranscript
      );

    const record: CallRecord = {
      ...baseRecord,
      whatsappReport: finalReport,
    };

    onSaveCallRecord(record);
    setLastCompletedRecord(record);
    setEditableReport(finalReport);
    setIsSavingSummary(false);
  }

  async function handleCopyReport() {
    try {
      await navigator.clipboard.writeText(editableReport);
      setCopiedReport(true);
      window.setTimeout(() => setCopiedReport(false), 2000);
    } catch {
      // Clipboard blocked in restricted context
    }
  }

  function handleDownloadTranscript(record: CallRecord) {
    const content = buildPlainTextTranscript(record, config.maskPhoneNumbers);
    const safeName = record.callerName.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "call";
    downloadTextFile(`${safeName}-transcript.txt`, content);
  }

  const orbState: OrbState = !config.enabled && !inCall
    ? "paused"
    : isListening
      ? "listening"
      : isSpeaking
        ? "speaking"
        : isThinking
          ? "thinking"
          : "idle";

  const statusText = isListening
    ? callLanguage === "en"
      ? "Listening to caller..."
      : "कॉलर को सुन रहा हूँ..."
    : isThinking
      ? callLanguage === "en"
        ? "Preparing a natural reply..."
        : "समझकर जवाब तैयार हो रहा है..."
      : isSpeaking
        ? callLanguage === "en"
          ? "AI Assistant speaking..."
          : "AI असिस्टेंट बोल रहा है..."
        : inCall
          ? "Call connected — speak or type"
          : isSavingSummary
            ? "Saving text transcript & preparing WhatsApp report..."
            : "Ready to test a simulated call";

  const hasValidWhatsApp = isValidWhatsAppNumber(config.whatsappNumber);
  const waDraftUrl = hasValidWhatsApp
    ? buildWhatsAppDraftUrl(config.whatsappNumber, editableReport)
    : null;

  return (
    <div className="space-y-6 pb-8">
      {showIncomingRing && (
        <IncomingCallOverlay
          callerName={callerName}
          callerPhone={callerPhone}
          maskPhoneNumbers={config.maskPhoneNumbers}
          disclosureEnabled={config.aiDisclosureEnabled}
          languageLabel={LANGUAGE_LABELS[callLanguage]}
          onAcceptWithAI={() => void startCall()}
          onDecline={() => setShowIncomingRing(false)}
        />
      )}

      {/* Header + transparent notice */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Live Call Simulator
          </h1>
          <p className="text-sm text-[#9FAAD0] mt-1">
            Test incoming call permission, hands-free Hindi listening, full text saving, and post-call WhatsApp reports.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAndroidGuide}
          className="text-xs font-medium text-blue-300 hover:text-blue-200 self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
        >
          Android permission setup
        </button>
      </div>

      {/* Main split: Caller controls / Orb & Live transcript */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Active call stage */}
        <section className="lg:col-span-5 rounded-3xl bg-[#0D132B] border border-indigo-400/20 p-5 sm:p-6 flex flex-col items-center text-center space-y-5">
          {!inCall ? (
            <div className="w-full space-y-3 text-left">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#9FAAD0]">Simulate Caller From</span>
                <select
                  value={selectedRuleId}
                  onChange={(e) => handleSelectRule(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm text-white focus:outline-none focus:border-blue-400"
                >
                  <option value="custom">Custom / Unknown Caller</option>
                  {phoneRules.map((rule) => (
                    <option key={rule.id} value={rule.id}>
                      {rule.name} ({rule.phone})
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#9FAAD0]">Caller Name</span>
                  <input
                    type="text"
                    value={callerName}
                    onChange={(e) => setCallerName(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm text-white focus:outline-none focus:border-blue-400"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#9FAAD0]">Number</span>
                  <input
                    type="tel"
                    value={callerPhone}
                    onChange={(e) => setCallerPhone(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-xs font-mono tabular-nums text-white focus:outline-none focus:border-blue-400"
                  />
                </label>
              </div>
            </div>
          ) : (
            <div className="w-full flex items-center justify-between text-left border-b border-indigo-400/10 pb-3">
              <div className="min-w-0">
                <p className="text-base font-semibold text-white truncate">{callerName}</p>
                <p className="text-xs font-mono text-[#8D99C2] tabular-nums">
                  {maskPhone(callerPhone, config.maskPhoneNumbers)} · Simulated
                </p>
              </div>
              <span className="text-sm font-mono font-medium text-blue-300 tabular-nums">
                {formatDuration(elapsedSec)}
              </span>
            </div>
          )}

          {/* Language selector */}
          <div className="w-full flex items-center gap-1 p-1 rounded-xl bg-[#070B1D] border border-indigo-300/15">
            {(
              [
                { id: "hi", label: "हिन्दी" },
                { id: "auto", label: "Auto" },
                { id: "en", label: "English" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCallLanguage(opt.id)}
                className={`flex-1 min-h-[38px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  callLanguage === opt.id
                    ? "bg-gradient-to-r from-blue-500 to-violet-500 text-white"
                    : "text-[#9FAAD0] hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="py-1">
            <VoiceOrb state={orbState} size="md" />
          </div>

          <div className="space-y-1">
            <p className="text-sm font-medium text-white">{statusText}</p>
            <p className="text-xs text-[#8D99C2] flex items-center justify-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-300" />
              <span>
                {config.aiDisclosureEnabled
                  ? "Caller AI disclosure enabled"
                  : "Caller AI disclosure off"}
              </span>
            </p>
          </div>

          {/* Real browser mic permission + hands-free toggle */}
          <div className="w-full p-3 rounded-xl bg-[#070B1D] border border-indigo-400/15 space-y-2.5 text-left">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-white">Hands-Free Listening</p>
                <p className="text-[11px] text-[#8D99C2]">
                  Re-opens mic after each AI reply
                </p>
              </div>
              <ToggleSwitch
                checked={config.handsFreeListening}
                onChange={(handsFreeListening) => onUpdateConfig({ handsFreeListening })}
                label="Toggle hands-free listening"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-indigo-400/10">
              <span className="text-[11px] text-[#8D99C2]">
                Mic permission:{" "}
                <strong
                  className={
                    micPermission === "granted"
                      ? "text-blue-300"
                      : micPermission === "denied"
                        ? "text-rose-300"
                        : "text-indigo-200"
                  }
                >
                  {micPermission === "granted"
                    ? "Allowed"
                    : micPermission === "denied"
                      ? "Blocked"
                      : "Not granted yet"}
                </strong>
              </span>
              {micPermission !== "granted" && (
                <button
                  type="button"
                  onClick={() => void checkMicPermissionInteractive()}
                  className="text-[11px] font-medium text-blue-300 hover:text-blue-200 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Allow Mic
                </button>
              )}
            </div>
          </div>

          {/* Primary call action buttons */}
          <div className="w-full space-y-2.5">
            <div className="w-full flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onUpdateConfig({ voiceOutputEnabled: !config.voiceOutputEnabled })}
                aria-label={config.voiceOutputEnabled ? "Mute AI voice" : "Unmute AI voice"}
                className="min-h-[48px] min-w-[48px] rounded-full bg-[#151E42] hover:bg-[#1D2856] border border-indigo-300/15 flex items-center justify-center text-[#D5DDF5] transition-colors cursor-pointer"
              >
                {config.voiceOutputEnabled ? (
                  <Volume2 className="w-5 h-5 text-blue-300" />
                ) : (
                  <VolumeX className="w-5 h-5 text-[#7D8AB4]" />
                )}
              </button>

              {!inCall ? (
                <button
                  type="button"
                  disabled={isSavingSummary}
                  onClick={() => void startCall()}
                  className="flex-1 inline-flex items-center justify-center gap-2 min-h-[50px] px-5 rounded-full bg-gradient-to-r from-blue-500 to-violet-500 hover:from-blue-400 hover:to-violet-400 text-white text-sm font-semibold shadow-[0_12px_30px_-8px_rgba(99,102,241,0.7)] transition-all active:scale-[0.98] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isSavingSummary ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Preparing Report...</span>
                    </>
                  ) : (
                    <>
                      <Phone className="w-4 h-4" />
                      <span>Start Call</span>
                    </>
                  )}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={toggleListening}
                    disabled={!speechSupported || isThinking}
                    aria-label={isListening ? "Stop listening" : "Speak as caller"}
                    className={`min-h-[50px] px-5 rounded-full inline-flex items-center justify-center gap-2 text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                      isListening
                        ? "bg-blue-500 text-white shadow-[0_0_24px_-4px_rgba(59,130,246,0.9)]"
                        : "bg-[#151E42] hover:bg-[#1E2B5E] text-white border border-indigo-300/20"
                    }`}
                  >
                    {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    <span>{isListening ? "Stop" : "Speak"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void endCallAndSummarize()}
                    aria-label="End call and prepare WhatsApp report"
                    className="min-h-[50px] px-5 rounded-full bg-rose-500/90 hover:bg-rose-500 text-white inline-flex items-center justify-center gap-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <PhoneOff className="w-4 h-4" />
                    <span>End</span>
                  </button>
                </>
              )}
            </div>

            {inCall && (
              <button
                type="button"
                onClick={() => {
                  const next = !aiPaused;
                  setAiPaused(next);
                  if (next) {
                    stopAllPlayback();
                    setIsSpeaking(false);
                  }
                }}
                className={`w-full min-h-[42px] px-4 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  aiPaused
                    ? "bg-amber-500/15 border-amber-400/40 text-amber-200 hover:bg-amber-500/25"
                    : "bg-[#151E42] hover:bg-[#1E2B5E] border-indigo-300/15 text-indigo-100"
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{aiPaused ? "AI Paused (You Took Over) — Tap to Resume AI" : "Pause AI & Take Over Call"}</span>
              </button>
            )}

            {!inCall && (
              <button
                type="button"
                disabled={isSavingSummary}
                onClick={() => setShowIncomingRing(true)}
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#151E42] hover:bg-[#1E2B5E] border border-indigo-300/15 text-xs font-medium text-indigo-100 inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <PhoneIncoming className="w-4 h-4 text-blue-300" />
                <span>Preview Incoming Call Screen</span>
              </button>
            )}
          </div>

          {voiceNote && <p className="text-[11px] text-[#8D99C2]">{voiceNote}</p>}
        </section>

        {/* Right: Live Transcript + Caller input */}
        <section className="lg:col-span-7 flex flex-col rounded-3xl bg-[#0D132B] border border-indigo-400/20 overflow-hidden min-h-[480px] max-h-[680px]">
          <div className="px-5 py-4 border-b border-indigo-400/10 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">Live Call Transcript</h2>
              <p className="text-xs text-[#8D99C2]">
                Powered by Gemini · Saved as text when call ends
              </p>
            </div>
            {messages.length > 0 && (
              <span className="text-xs text-[#8D99C2] tabular-nums">
                {messages.length} {messages.length === 1 ? "turn" : "turns"}
              </span>
            )}
          </div>

          {fallbackBanner && (
            <div className="mx-4 mt-4 p-3 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-start gap-2.5 text-xs text-amber-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{fallbackBanner}</span>
            </div>
          )}

          {errorMsg && (
            <div className="mx-4 mt-4 p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 flex items-start gap-2.5 text-xs text-rose-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Transcript stream */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.length === 0 && !isThinking ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-10">
                <p className="text-sm font-medium text-white">
                  Press Start Call or Preview Incoming Call Screen
                </p>
                <p className="text-xs text-[#8D99C2] mt-1 max-w-sm">
                  The AI answers with caller disclosure, listens in Hindi or English, replies intelligently, saves the complete text transcript, and prepares your WhatsApp report.
                </p>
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
                      className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        isAI
                          ? "bg-[#151D3F] border border-indigo-300/15 text-[#F1F5FF]"
                          : "bg-gradient-to-r from-blue-600/80 to-violet-600/80 text-white"
                      }`}
                    >
                      <p>{msg.text}</p>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#7D8AB4] px-1">
                      <span>{isAI ? "AI Assistant" : callerName}</span>
                      {msg.detectedLanguage && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {msg.detectedLanguage === "hi"
                              ? "Hindi"
                              : msg.detectedLanguage === "bilingual"
                                ? "EN / HI"
                                : "English"}
                          </span>
                        </>
                      )}
                      {msg.disclosureIncluded && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-blue-300">AI disclosure played</span>
                        </>
                      )}
                      {msg.fallbackUsed && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-300">Backup reply</span>
                        </>
                      )}
                      {isAI && (
                        <button
                          type="button"
                          onClick={() => void speakText(msg.text, msg.detectedLanguage || callLanguage)}
                          className="inline-flex items-center gap-1 text-blue-300 hover:text-blue-200 ml-1 cursor-pointer"
                          aria-label="Replay AI message"
                        >
                          <Volume2 className="w-3 h-3" />
                          <span>Replay</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {isThinking && (
              <div className="flex items-center gap-2 text-xs text-blue-300 px-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>AI is responding...</span>
              </div>
            )}
            <div ref={transcriptEndRef} />
          </div>

          {/* Quick caller test prompts + text input */}
          <div className="p-4 border-t border-indigo-400/10 bg-[#090E23] space-y-3">
            {inCall && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {SAMPLE_CALLER_PROMPTS.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    disabled={isThinking}
                    onClick={() => void sendCallerTurn(sample.text)}
                    className="min-h-[34px] px-3 rounded-lg bg-[#141D3F] hover:bg-[#1C2855] border border-indigo-300/15 text-[11px] font-medium text-indigo-100 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!inCall) return;
                void sendCallerTurn(inputText);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                disabled={!inCall || isThinking}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder={
                  inCall
                    ? "Speak or type caller message in Hindi or English..."
                    : "Start the simulated call first..."
                }
                className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#0D132B] border border-indigo-400/20 text-sm text-white placeholder:text-[#68759F] focus:outline-none focus:border-blue-400 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!inCall || isThinking || !inputText.trim()}
                aria-label="Send caller message"
                className="min-h-[46px] min-w-[46px] rounded-xl bg-gradient-to-r from-blue-500 to-violet-500 hover:from-blue-400 hover:to-violet-400 text-white flex items-center justify-center transition-colors disabled:opacity-40 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </section>
      </div>

      {/* Post-call WhatsApp Report & Full Text Transcript Panel */}
      {lastCompletedRecord && (
        <section className="rounded-3xl bg-[#0D132B] border border-blue-400/30 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-indigo-400/10 pb-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-violet-500/20 text-violet-300 flex items-center justify-center shrink-0">
                <MessageCircle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-white">
                  WhatsApp Report Ready & Transcript Saved
                </h2>
                <p className="text-xs text-[#9FAAD0] mt-0.5">
                  {lastCompletedRecord.callerName} · {formatDuration(lastCompletedRecord.durationSec)} ·{" "}
                  Saved locally to Call History
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleDownloadTranscript(lastCompletedRecord)}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-xl bg-[#151E42] hover:bg-[#1D2856] border border-indigo-300/15 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4 text-blue-300" />
              <span>Download .txt</span>
            </button>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#B6C0E0]">
              Review or edit your WhatsApp report before opening WhatsApp
            </span>
            <textarea
              rows={8}
              value={editableReport}
              onChange={(e) => setEditableReport(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm text-[#EEF3FF] leading-relaxed focus:outline-none focus:border-blue-400"
            />
          </label>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-xs text-[#8D99C2] leading-relaxed max-w-xl">
              No fake delivery: opening the WhatsApp link pre-fills this message for you to press Send inside WhatsApp. Automatic background sending requires Meta WhatsApp Business Cloud API.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopyReport()}
                className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#151E42] hover:bg-[#1D2856] text-xs font-medium text-indigo-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedReport ? (
                  <Check className="w-4 h-4 text-blue-300" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                <span>{copiedReport ? "Copied" : "Copy Report"}</span>
              </button>

              {waDraftUrl ? (
                <a
                  href={waDraftUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-blue-500 to-violet-500 hover:from-blue-400 hover:to-violet-400 text-white text-xs font-semibold transition-all whitespace-nowrap shrink-0"
                >
                  <span>Open WhatsApp Draft</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={onOpenWhatsAppSettings}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-blue-500 to-violet-500 hover:from-blue-400 hover:to-violet-400 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Add WhatsApp Number</span>
                </button>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
