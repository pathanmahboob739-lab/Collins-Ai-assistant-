import { useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Loader2,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  Sliders,
  Trash2,
  Volume2,
} from "lucide-react";
import {
  TONE_LABELS,
  VOICE_OPTIONS,
  type AssistantConfig,
  type AssistantTone,
  type GeminiVoiceName,
  type LanguageMode,
  type SettingsSubTab,
} from "../types";
import { synthesizeAndPlay } from "../lib/audio";
import {
  buildFallbackWhatsAppReport,
  buildWhatsAppDraftUrl,
  isValidWhatsAppNumber,
  normalizeWhatsAppDigits,
} from "../lib/storage";
import { ToggleSwitch } from "./ToggleSwitch";
import { PWAInstallButton } from "./PWAInstallButton";
import { MicPermissionCard } from "./MicPermissionCard";
import { AndroidIntegrationPanel } from "./AndroidIntegrationPanel";

interface SettingsViewProps {
  config: AssistantConfig;
  initialSubTab: SettingsSubTab;
  onUpdateConfig: (partial: Partial<AssistantConfig>) => void;
  onWipeAllData: () => void;
}

const AVAILABILITY_PRESETS = [
  "In a meeting and unable to pick up right now",
  "Driving safely right now — please take a short message",
  "Focusing on work until 5 PM",
  "Unavailable for a moment — will call back soon",
];

const ANDROID_MANIFEST_SNIPPET = `<uses-permission android:name="android.permission.READ_CONTACTS" />
<uses-permission android:name="android.permission.READ_CALL_LOG" />
<uses-permission android:name="android.permission.READ_PHONE_STATE" />
<uses-permission android:name="android.permission.ANSWER_PHONE_CALLS" />
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

<service
    android:name=".service.AiCallScreeningService"
    android:permission="android.permission.BIND_SCREENING_SERVICE"
    android:exported="true">
    <intent-filter>
        <action android:name="android.telecom.CallScreeningService" />
    </intent-filter>
</service>`;

const OEM_COMPATIBILITY = [
  {
    oem: "Google Pixel",
    os: "Android 10 – 15",
    notes: "Full CallScreeningService support; lowest background kill risk.",
  },
  {
    oem: "Samsung (One UI)",
    os: "Android 10 – 15",
    notes: "Add app to 'Never sleeping apps' under Device Care for reliable screening.",
  },
  {
    oem: "Xiaomi / Redmi / Poco",
    os: "Android 10 – 15",
    notes: "Enable Autostart and set Battery Saver to 'No restrictions' in HyperOS/MIUI.",
  },
  {
    oem: "OnePlus / Oppo / Realme",
    os: "Android 10 – 15",
    notes: "Allow Background Activity & disable App Auto-Optimize on ColorOS/OxygenOS.",
  },
  {
    oem: "Vivo / iQOO",
    os: "Android 10 – 15",
    notes: "Enable High Background Power Consumption in FuntouchOS settings.",
  },
];

export function SettingsView({
  config,
  initialSubTab,
  onUpdateConfig,
  onWipeAllData,
}: SettingsViewProps) {
  const [subTab, setSubTab] = useState<SettingsSubTab>(initialSubTab);
  const [previewingVoice, setPreviewingVoice] = useState<GeminiVoiceName | null>(null);
  const [copiedManifest, setCopiedManifest] = useState(false);
  const [copiedPreview, setCopiedPreview] = useState(false);
  const [copiedListing, setCopiedListing] = useState(false);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  async function previewVoice(voiceName: GeminiVoiceName) {
    setPreviewingVoice(voiceName);
    const sample =
      config.defaultLanguage === "hi"
        ? `नमस्ते, मैं ${config.ownerName || "Alex"} का AI कॉलिंग असिस्टेंट हूँ।`
        : `Hello, you are speaking with the AI calling assistant for ${config.ownerName || "Alex"}.`;
    await synthesizeAndPlay(
      sample,
      config.defaultLanguage === "hi" ? "hi" : "en",
      voiceName
    );
    setPreviewingVoice(null);
  }

  async function copyManifest() {
    try {
      await navigator.clipboard.writeText(ANDROID_MANIFEST_SNIPPET);
      setCopiedManifest(true);
      window.setTimeout(() => setCopiedManifest(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  function showSaved() {
    setSavedToast("Settings saved locally.");
    window.setTimeout(() => setSavedToast(null), 1800);
  }

  const sampleReportText = buildFallbackWhatsAppReport(
    {
      callerName: "Sample Format Preview",
      callerPhone: "+91 98000 00000",
      startedAt: new Date().toISOString(),
      durationSec: 42,
      summary:
        "Preview of how your post-call WhatsApp report will look once a real test call finishes.",
      callerIntent: "Format Preview",
      actionItems: ["Review saved transcript in Call History"],
      urgent: false,
      callbackSuggested: true,
      messages: [
        {
          id: "p1",
          role: "assistant",
          text:
            config.whatsappReportLanguage === "en"
              ? config.greetingEn
              : config.greetingHi,
          timestamp: new Date().toISOString(),
        },
        {
          id: "p2",
          role: "caller",
          text:
            config.whatsappReportLanguage === "en"
              ? "Please ask them to call back regarding tomorrow's meeting."
              : "कृपया उन्हें कल की मीटिंग के बारे में वापस कॉल करने को बोल दें।",
          timestamp: new Date().toISOString(),
        },
      ],
    },
    config.whatsappReportLanguage,
    config.whatsappIncludeTranscript
  );

  const validWhatsApp = isValidWhatsAppNumber(config.whatsappNumber);
  const waPreviewUrl = validWhatsApp
    ? buildWhatsAppDraftUrl(config.whatsappNumber, sampleReportText)
    : null;

  async function copySampleReport() {
    try {
      await navigator.clipboard.writeText(sampleReportText);
      setCopiedPreview(true);
      window.setTimeout(() => setCopiedPreview(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Settings</h1>
          <p className="text-sm text-[#9FAAD0] mt-1">
            Customize Hindi & English responses, WhatsApp report delivery, privacy disclosure, and Android setup.
          </p>
        </div>
        {savedToast && <span className="text-xs font-medium text-blue-300">{savedToast}</span>}
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex w-full sm:w-auto sm:inline-flex items-center gap-1 p-1 rounded-xl bg-[#0D132B] border border-indigo-400/15 overflow-x-auto">
        {(
          [
            { id: "responses", label: "Responses", icon: Sliders },
            { id: "whatsapp", label: "WhatsApp", icon: MessageCircle },
            { id: "privacy", label: "Privacy", icon: ShieldCheck },
            { id: "android", label: "Android Setup", icon: Smartphone },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? "bg-gradient-to-r from-blue-500 to-violet-500 text-white"
                  : "text-[#9FAAD0] hover:text-white"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {subTab === "responses" && (
        <div className="space-y-6">
          <section className="rounded-2xl bg-[#0D132B] border border-indigo-400/15 p-5 sm:p-6 space-y-5">
            <h2 className="text-base font-semibold text-white">Identity, Language & Voice</h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#B6C0E0]">Your Name</span>
                <input
                  type="text"
                  value={config.ownerName}
                  onChange={(e) => {
                    onUpdateConfig({ ownerName: e.target.value });
                    showSaved();
                  }}
                  placeholder="Alex"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm text-white focus:outline-none focus:border-blue-400"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#B6C0E0]">Default Language</span>
                <select
                  value={config.defaultLanguage}
                  onChange={(e) => {
                    onUpdateConfig({ defaultLanguage: e.target.value as LanguageMode });
                    showSaved();
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm text-white focus:outline-none focus:border-blue-400"
                >
                  <option value="hi">Hindi (हिन्दी)</option>
                  <option value="auto">Auto-Detect (EN / HI)</option>
                  <option value="en">English</option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#B6C0E0]">Conversation Tone</span>
                <select
                  value={config.tone}
                  onChange={(e) => {
                    onUpdateConfig({ tone: e.target.value as AssistantTone });
                    showSaved();
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm text-white focus:outline-none focus:border-blue-400"
                >
                  {(Object.keys(TONE_LABELS) as AssistantTone[]).map((t) => (
                    <option key={t} value={t}>
                      {TONE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#B6C0E0]">Assistant Voice</span>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#8D99C2]">Speak replies</span>
                  <ToggleSwitch
                    checked={config.voiceOutputEnabled}
                    onChange={(voiceOutputEnabled) => {
                      onUpdateConfig({ voiceOutputEnabled });
                      showSaved();
                    }}
                    label="Enable spoken AI voice replies"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {VOICE_OPTIONS.map((v) => {
                  const selected = config.voiceName === v.id;
                  const loading = previewingVoice === v.id;
                  return (
                    <div
                      key={v.id}
                      className={`p-3 rounded-xl border transition-colors flex flex-col justify-between gap-2 ${
                        selected
                          ? "bg-indigo-500/15 border-blue-400/50"
                          : "bg-[#070B1D] border-indigo-400/15"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateConfig({ voiceName: v.id });
                          showSaved();
                        }}
                        className="text-left cursor-pointer"
                      >
                        <p className="text-sm font-semibold text-white">{v.label}</p>
                        <p className="text-[11px] text-[#8D99C2]">{v.description}</p>
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => void previewVoice(v.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-300 hover:text-blue-200 cursor-pointer disabled:opacity-60"
                      >
                        {loading ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Volume2 className="w-3 h-3" />
                        )}
                        <span>{loading ? "Playing..." : "Preview"}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="rounded-2xl bg-[#0D132B] border border-indigo-400/15 p-5 sm:p-6 space-y-5">
            <h2 className="text-base font-semibold text-white">Custom Greetings & Availability</h2>

            <div className="space-y-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#B6C0E0]">Current Availability Context</span>
                <input
                  type="text"
                  value={config.availabilityContext}
                  onChange={(e) => {
                    onUpdateConfig({ availabilityContext: e.target.value });
                    showSaved();
                  }}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm text-white focus:outline-none focus:border-blue-400"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                {AVAILABILITY_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      onUpdateConfig({ availabilityContext: preset });
                      showSaved();
                    }}
                    className="min-h-[34px] px-3 rounded-lg bg-[#151E42] hover:bg-[#1D2856] text-[11px] font-medium text-indigo-100 transition-colors cursor-pointer"
                  >
                    {preset.split(" — ")[0]}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#B6C0E0]">Hindi Opening Greeting (हिन्दी)</span>
                <textarea
                  rows={3}
                  value={config.greetingHi}
                  onChange={(e) => {
                    onUpdateConfig({ greetingHi: e.target.value });
                    showSaved();
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm text-white focus:outline-none focus:border-blue-400 resize-none"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#B6C0E0]">English Opening Greeting</span>
                <textarea
                  rows={3}
                  value={config.greetingEn}
                  onChange={(e) => {
                    onUpdateConfig({ greetingEn: e.target.value });
                    showSaved();
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm text-white focus:outline-none focus:border-blue-400 resize-none"
                />
              </label>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#B6C0E0]">
                Custom Response Instructions & FAQs
              </span>
              <textarea
                rows={4}
                value={config.customInstructions}
                onChange={(e) => {
                  onUpdateConfig({ customInstructions: e.target.value });
                  showSaved();
                }}
                placeholder="Explain how the AI should handle delivery calls, work inquiries, or urgent family calls..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm text-white focus:outline-none focus:border-blue-400 resize-none"
              />
            </label>
          </section>
        </div>
      )}

      {subTab === "whatsapp" && (
        <div className="space-y-6">
          <section className="rounded-2xl bg-[#0D132B] border border-indigo-400/15 p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-white">Your WhatsApp Report Number</h2>
              <p className="text-xs text-[#9FAAD0] mt-1 leading-relaxed">
                Enter your WhatsApp phone number including country code (for example, +91 for India). Stored locally on this device.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#B6C0E0]">WhatsApp Number</span>
                <input
                  type="tel"
                  value={config.whatsappNumber}
                  onChange={(e) => {
                    onUpdateConfig({ whatsappNumber: e.target.value });
                    showSaved();
                  }}
                  placeholder="+91 98765 43210"
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm font-mono tabular-nums text-white placeholder:text-[#68759F] focus:outline-none focus:border-blue-400"
                />
                <p className="text-[11px] text-[#8D99C2]">
                  {!config.whatsappNumber.trim()
                    ? "Not configured yet — required to open pre-filled WhatsApp drafts."
                    : validWhatsApp
                      ? `Ready for wa.me/${normalizeWhatsAppDigits(config.whatsappNumber)}`
                      : "Enter 10 to 15 digits including country code."}
                </p>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[#B6C0E0]">Report Language</span>
                <select
                  value={config.whatsappReportLanguage}
                  onChange={(e) => {
                    onUpdateConfig({ whatsappReportLanguage: e.target.value as LanguageMode });
                    showSaved();
                  }}
                  className="w-full min-h-[46px] px-3 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm text-white focus:outline-none focus:border-blue-400"
                >
                  <option value="hi">Hindi (हिन्दी)</option>
                  <option value="auto">Bilingual (Hindi + English)</option>
                  <option value="en">English</option>
                </select>
              </label>
            </div>

            <div className="divide-y divide-indigo-400/10 pt-2">
              <div className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-white">
                    Prepare WhatsApp Report After Every Call
                  </p>
                  <p className="text-xs text-[#8D99C2]">
                    Generates a structured summary draft automatically when you end a call.
                  </p>
                </div>
                <ToggleSwitch
                  checked={config.whatsappAutoPrepare}
                  onChange={(whatsappAutoPrepare) => {
                    onUpdateConfig({ whatsappAutoPrepare });
                    showSaved();
                  }}
                  label="Automatically prepare WhatsApp report after calls"
                />
              </div>

              <div className="py-3.5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-white">
                    Include Full Conversation Text in Report
                  </p>
                  <p className="text-xs text-[#8D99C2]">
                    Appends every spoken turn below the call summary inside the WhatsApp draft.
                  </p>
                </div>
                <ToggleSwitch
                  checked={config.whatsappIncludeTranscript}
                  onChange={(whatsappIncludeTranscript) => {
                    onUpdateConfig({ whatsappIncludeTranscript });
                    showSaved();
                  }}
                  label="Include full conversation transcript in WhatsApp report"
                />
              </div>
            </div>
          </section>

          {/* Honest delivery explanation */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-[#0D132B] border border-blue-400/25 p-5 space-y-2">
              <h3 className="text-sm font-semibold text-white">Works Now (Draft Handoff)</h3>
              <p className="text-xs text-[#CFD8F2] leading-relaxed">
                This prototype prepares your real Hindi/English report and opens a genuine <span className="font-mono text-blue-200">wa.me</span> WhatsApp link pre-filled to your number. You review the message and tap Send in WhatsApp yourself.
              </p>
            </div>
            <div className="rounded-2xl bg-[#0D132B] border border-violet-400/25 p-5 space-y-2">
              <h3 className="text-sm font-semibold text-white">
                Automatic Background Sending (Production)
              </h3>
              <p className="text-xs text-[#CFD8F2] leading-relaxed">
                Sending WhatsApp messages automatically without user taps requires a verified <strong className="text-white">Meta WhatsApp Business Cloud API</strong> account, approved message template, and server-side Graph API credentials. No messages are faked as sent here.
              </p>
            </div>
          </section>

          {/* Sample format preview */}
          <section className="rounded-2xl bg-[#0D132B] border border-indigo-400/15 p-5 sm:p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">Sample Format Preview</h3>
                <p className="text-xs text-[#8D99C2]">
                  Shows how your current language and transcript settings format a report.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void copySampleReport()}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-[#151E42] hover:bg-[#1D2856] text-xs font-medium text-indigo-100 cursor-pointer"
                >
                  {copiedPreview ? (
                    <Check className="w-3.5 h-3.5 text-blue-300" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedPreview ? "Copied" : "Copy"}</span>
                </button>
                {waPreviewUrl && (
                  <a
                    href={waPreviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-lg bg-gradient-to-r from-blue-500 to-violet-500 text-xs font-semibold text-white"
                  >
                    <span>Test Draft Link</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>

            <pre className="p-4 rounded-xl bg-[#070B1D] border border-indigo-400/15 text-xs text-[#E5ECFF] whitespace-pre-wrap font-sans leading-relaxed">
              {sampleReportText}
            </pre>
          </section>
        </div>
      )}

      {subTab === "privacy" && (
        <div className="space-y-6">
          <section className="rounded-2xl bg-[#0D132B] border border-indigo-400/15 divide-y divide-indigo-400/10">
            <div className="p-5 sm:p-6 flex items-start justify-between gap-4">
              <div className="space-y-1 max-w-xl">
                <h2 className="text-sm font-semibold text-white">
                  Inform Callers They Are Speaking With AI
                </h2>
                <p className="text-xs text-[#9FAAD0] leading-relaxed">
                  Recommended and strongly advised for caller trust and legal compliance. When enabled, every conversation begins with a clear Hindi or English disclosure that the caller is talking to an AI assistant.
                </p>
              </div>
              <ToggleSwitch
                checked={config.aiDisclosureEnabled}
                onChange={(aiDisclosureEnabled) => {
                  onUpdateConfig({ aiDisclosureEnabled });
                  showSaved();
                }}
                label="Inform callers they are speaking with an AI assistant"
              />
            </div>

            {!config.aiDisclosureEnabled && (
              <div className="px-5 py-3 bg-amber-500/10 text-xs text-amber-200">
                Disclosure is turned off. Many regions require notifying callers before automated AI interaction or recording.
              </div>
            )}

            <div className="p-5 sm:p-6 flex items-start justify-between gap-4">
              <div className="space-y-1 max-w-xl">
                <h3 className="text-sm font-semibold text-white">Mask Phone Numbers in UI</h3>
                <p className="text-xs text-[#9FAAD0]">
                  Show only the last 4 digits across Home, Numbers, History, and Simulator screens.
                </p>
              </div>
              <ToggleSwitch
                checked={config.maskPhoneNumbers}
                onChange={(maskPhoneNumbers) => {
                  onUpdateConfig({ maskPhoneNumbers });
                  showSaved();
                }}
                label="Mask phone numbers"
              />
            </div>

            <div className="p-5 sm:p-6 flex items-start justify-between gap-4">
              <div className="space-y-1 max-w-xl">
                <h3 className="text-sm font-semibold text-white">Save Complete Call Transcripts</h3>
                <p className="text-xs text-[#9FAAD0]">
                  Keep full conversation text locally in Call History for .txt download and WhatsApp reports.
                </p>
              </div>
              <ToggleSwitch
                checked={config.saveTranscripts}
                onChange={(saveTranscripts) => {
                  onUpdateConfig({ saveTranscripts });
                  showSaved();
                }}
                label="Save call transcripts locally"
              />
            </div>

            <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-white">Auto-Delete Local Call History</h3>
                <p className="text-xs text-[#9FAAD0]">
                  Automatically prune call logs older than the selected period.
                </p>
              </div>
              <select
                value={config.retentionDays}
                onChange={(e) => {
                  onUpdateConfig({ retentionDays: Number(e.target.value) });
                  showSaved();
                }}
                className="min-h-[42px] px-3 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm text-white focus:outline-none focus:border-blue-400"
              >
                <option value={7}>7 days</option>
                <option value={30}>30 days</option>
                <option value={90}>90 days</option>
                <option value={0}>Keep until cleared</option>
              </select>
            </div>
          </section>

          <section className="rounded-2xl bg-[#0D132B] border border-indigo-400/15 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-white">Local-Only Data Storage</h3>
              <p className="text-xs text-[#9FAAD0] mt-1 max-w-lg leading-relaxed">
                Your phone rules, WhatsApp number, custom greetings, and saved transcripts live solely in this device&apos;s browser storage. Audio is processed only to generate live replies and is not stored as recordings.
              </p>
            </div>
            {confirmWipe ? (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onWipeAllData();
                    setConfirmWipe(false);
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-rose-500/25 text-rose-200 border border-rose-400/40 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Confirm Erase
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmWipe(false)}
                  className="min-h-[44px] px-3 rounded-xl text-xs text-[#9FAAD0] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmWipe(true)}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-400/25 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Erase All Data</span>
              </button>
            )}
          </section>
        </div>
      )}

      {subTab === "android" && (
        <div className="space-y-6">
          {/* Install as Android Web App (PWA) card */}
          <section className="rounded-2xl bg-gradient-to-br from-blue-500/15 via-[#0D132B] to-violet-500/15 border border-blue-400/30 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 max-w-xl">
              <h2 className="text-base font-semibold text-white">
                Install App on Android (PWA)
              </h2>
              <p className="text-xs text-[#CFD8F2] leading-relaxed">
                Install this working prototype directly onto your Android home screen with Chrome (full-screen app icon, offline saved history, no Play Store needed). A native <span className="font-mono text-indigo-200">.apk</span> file with automatic SIM-call handling must be compiled separately in Android Studio.
              </p>
            </div>
            <PWAInstallButton variant="card" />
          </section>

          {/* Live browser permission status & mic test */}
          <MicPermissionCard />

          {/* Native Android Calling Integration Kit + PWA vs Native Guide */}
          <AndroidIntegrationPanel />

          {/* Prototype vs Native honesty matrix */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-[#0D132B] border border-blue-400/25 p-5 sm:p-6 space-y-3">
              <h2 className="text-base font-semibold text-white">Works Right Now in This Prototype</h2>
              <ul className="space-y-2 text-sm text-[#CFD8F2]">
                <li>• Simulated Android incoming call screen with mic permission gate</li>
                <li>• Hands-free Hindi & English voice conversation via Gemini</li>
                <li>• Complete conversation saved as text + one-tap .txt download</li>
                <li>• AI-prepared Hindi/English WhatsApp reports + real wa.me draft link</li>
                <li>• Personal WhatsApp number & report preferences saved locally</li>
                <li>• Selecting specific phone numbers & per-caller custom scripts</li>
              </ul>
            </div>

            <div className="rounded-2xl bg-[#0D132B] border border-violet-400/25 p-5 sm:p-6 space-y-3">
              <h2 className="text-base font-semibold text-white">
                Requires Native Android App / Cloud Services
              </h2>
              <ul className="space-y-2 text-sm text-[#CFD8F2]">
                <li>• Automatically answering real SIM/cellular incoming calls</li>
                <li>• Injecting AI voice directly into the cellular call uplink</li>
                <li>• Reading device Contacts & Call Log via native permissions</li>
                <li>• Background call screening while the screen is locked</li>
                <li>• Silent background WhatsApp sending (Meta Business Cloud API)</li>
              </ul>
            </div>
          </section>

          {/* Recommended cross-device production architecture */}
          <section className="rounded-2xl bg-[#0D132B] border border-indigo-400/15 p-5 sm:p-6 space-y-3">
            <h2 className="text-base font-semibold text-white">
              Recommended Setup for Real Android Calling + Auto WhatsApp
            </h2>
            <p className="text-sm text-[#B6C0E0] leading-relaxed">
              Stock Android prevents third-party apps from injecting AI audio directly into regular SIM calls. For reliable support across Android 8.0–15:
            </p>
            <ol className="list-decimal list-inside space-y-1.5 text-sm text-[#CFD8F2]">
              <li>
                Build a lightweight Kotlin companion app requesting <span className="font-mono text-blue-200">CallScreeningService</span> and runtime call permissions.
              </li>
              <li>
                Use carrier <strong className="text-white">Conditional Call Forwarding</strong> (<span className="font-mono text-indigo-200">*61*</span> no-answer / <span className="font-mono text-indigo-200">*67*</span> busy) to route calls to a telephony bridge (Exotel, Twilio, Telnyx, or LiveKit SIP) wired to Gemini Live API for live Hindi voice.
              </li>
              <li>
                After each call ends, trigger your backend webhook to post the Hindi summary to your WhatsApp number via <strong className="text-white">Meta WhatsApp Business Cloud API</strong> using an approved template.
              </li>
            </ol>
          </section>

          {/* OEM table */}
          <section className="rounded-2xl bg-[#0D132B] border border-indigo-400/15 overflow-hidden">
            <div className="px-5 py-4 border-b border-indigo-400/10">
              <h2 className="text-base font-semibold text-white">Android Device Compatibility Checklist</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-indigo-400/10 text-xs text-[#8D99C2]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Manufacturer / UI</th>
                    <th className="px-5 py-3 font-medium">Target OS</th>
                    <th className="px-5 py-3 font-medium">Setup Guidance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-indigo-400/10 text-[#CFD8F2]">
                  {OEM_COMPATIBILITY.map((row) => (
                    <tr key={row.oem}>
                      <td className="px-5 py-3 font-medium text-white whitespace-nowrap">{row.oem}</td>
                      <td className="px-5 py-3 tabular-nums whitespace-nowrap text-blue-200">
                        {row.os}
                      </td>
                      <td className="px-5 py-3 text-xs text-[#9FAAD0] min-w-[240px]">{row.notes}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Manifest snippet */}
          <section className="rounded-2xl bg-[#0D132B] border border-indigo-400/15 overflow-hidden">
            <div className="px-5 py-4 border-b border-indigo-400/10 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">Android Permissions Reference</h2>
                <p className="text-xs text-[#8D99C2]">
                  Required entries for <span className="font-mono">AndroidManifest.xml</span> in a native build
                </p>
              </div>
              <button
                type="button"
                onClick={() => void copyManifest()}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg bg-[#151E42] hover:bg-[#1D2856] text-xs font-medium text-indigo-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedManifest ? (
                  <Check className="w-3.5 h-3.5 text-blue-300" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedManifest ? "Copied" : "Copy XML"}</span>
              </button>
            </div>
            <pre className="p-5 text-xs font-mono text-blue-100/90 overflow-x-auto leading-relaxed bg-[#070B1D]">
              {ANDROID_MANIFEST_SNIPPET}
            </pre>
          </section>

          {/* App description & store listing */}
          <section className="rounded-2xl bg-[#0D132B] border border-indigo-400/15 overflow-hidden">
            <div className="px-5 py-4 border-b border-indigo-400/10 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">
                  MAHBOOB AI – Smart Calling Assistant
                </h2>
                <p className="text-xs text-[#8D99C2]">
                  Short description &amp; store listing copy
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const fullListing = [
                    "MAHBOOB AI – Smart Calling Assistant",
                    "",
                    "Short Description:",
                    "Your smart AI calling assistant for intelligent conversations and call management.",
                    "",
                    "Full Description:",
                    "Introducing MAHBOOB AI – Your Smart Calling Assistant!",
                    "MAHBOOB AI is designed to make call management smarter and easier with AI technology.",
                    "",
                    "Main Features:",
                    "- Smart Call Assistant – Manage your calling experience.",
                    "- AI Conversations – AI-powered voice conversations.",
                    "- Multiple Languages – Designed for Hindi and English support.",
                    "- Call Transcripts – Save and review conversations.",
                    "- Call Reports – Organize your call information.",
                    "- Easy Settings – Customize your assistant.",
                    "- Privacy Controls – Manage your data and privacy settings.",
                    "",
                    "MAHBOOB AI – Smart Calling, Smarter Life!",
                    "",
                    "Note: Features depend on device compatibility, permissions and supported services.",
                  ].join("\n");
                  navigator.clipboard
                    .writeText(fullListing)
                    .then(() => {
                      setCopiedListing(true);
                      window.setTimeout(() => setCopiedListing(false), 2000);
                    })
                    .catch(() => {});
                }}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg bg-[#151E42] hover:bg-[#1D2856] text-xs font-medium text-indigo-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedListing ? (
                  <Check className="w-3.5 h-3.5 text-blue-300" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedListing ? "Copied" : "Copy Listing"}</span>
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm text-[#CFD8F2] leading-relaxed">
              <p className="text-white font-medium">
                Your smart AI calling assistant for intelligent conversations and call management.
              </p>
              <p className="text-xs text-[#9FAAD0]">
                Smart Call Assistant · AI Conversations · Hindi &amp; English Support · Call Transcripts · Call Reports · Easy Settings · Privacy Controls
              </p>
              <p className="text-xs text-blue-300 font-medium">
                MAHBOOB AI – Smart Calling, Smarter Life!
              </p>
              <p className="text-[11px] text-[#7D8AB4]">
                Note: Features depend on device compatibility, permissions and supported services.
              </p>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
