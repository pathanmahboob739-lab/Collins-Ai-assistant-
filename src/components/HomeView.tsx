import { useMemo, useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  History,
  Info,
  Languages,
  MessageCircle,
  MessageSquare,
  Mic,
  PhoneCall,
  PhoneIncoming,
  Search,
  Smartphone,
  Users,
} from "lucide-react";
import {
  LANGUAGE_LABELS,
  RULE_ACTION_LABELS,
  type ActivationScope,
  type AppTab,
  type AssistantConfig,
  type CallRecord,
  type PhoneRule,
  type SettingsSubTab,
} from "../types";
import {
  formatDuration,
  formatRelativeDate,
  isValidWhatsAppNumber,
  maskPhone,
} from "../lib/storage";
import { ToggleSwitch } from "./ToggleSwitch";
import { VoiceOrb } from "./VoiceOrb";
import { MicPermissionCard } from "./MicPermissionCard";

interface HomeViewProps {
  config: AssistantConfig;
  phoneRules: PhoneRule[];
  callHistory: CallRecord[];
  onUpdateConfig: (partial: Partial<AssistantConfig>) => void;
  onNavigate: (tab: AppTab, settingsSub?: SettingsSubTab) => void;
  onQuickSimulateCaller: (rule?: PhoneRule, autoRing?: boolean) => void;
  onRequestSmartCall: (name: string, phone: string, rule?: PhoneRule) => void;
  onOpenVoiceCommand: () => void;
}

const SCOPE_OPTIONS: Array<{ id: ActivationScope; label: string; hint: string }> = [
  { id: "selected", label: "Selected", hint: "Only enabled numbers in your list" },
  { id: "unknown", label: "Unknown", hint: "Unsaved callers not in your list" },
  { id: "all", label: "All Calls", hint: "Route all prototype calls to AI" },
];

export function HomeView({
  config,
  phoneRules,
  callHistory,
  onUpdateConfig,
  onNavigate,
  onQuickSimulateCaller,
  onRequestSmartCall,
  onOpenVoiceCommand,
}: HomeViewProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [contactQuery, setContactQuery] = useState("");
  const activeNumbersCount = phoneRules.filter((r) => r.enabled && r.rule !== "bypass").length;
  const recentCalls = callHistory.slice(0, 3);
  const topRules = phoneRules.slice(0, 4);
  const activeScopeHint =
    SCOPE_OPTIONS.find((s) => s.id === config.activationScope)?.hint ?? "";
  const whatsappReady = isValidWhatsAppNumber(config.whatsappNumber);

  const matchedContacts = useMemo(() => {
    const q = contactQuery.trim().toLowerCase();
    if (!q) return [];
    return phoneRules.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.label.toLowerCase().includes(q)
    );
  }, [contactQuery, phoneRules]);

  return (
    <div className="space-y-6 pb-8">
      {/* Hero control panel */}
      <section className="relative overflow-hidden rounded-3xl border border-indigo-400/20 bg-[#0B1026]">
        {!heroImgFailed && (
          <img
            src="/src/assets/images/ambient_indigo_wave_1797083525651.jpg"
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-75 pointer-events-none"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-[#070B1E]/90 via-[#0B1026]/70 to-[#141136]/80 pointer-events-none"
        />

        <div className="relative p-5 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-xl space-y-5">
            <div className="flex items-center justify-between lg:justify-start gap-4">
              <div>
                <p className="text-xs font-medium text-blue-300/90 tracking-wide">
                  MAHBOOB AI · Smart Calling, Smarter Life!
                </p>
                <h1 className="mt-1 text-2xl sm:text-4xl font-bold tracking-tight text-white">
                  {config.enabled ? "Smart Calling Assistant" : "Assistant is Paused"}
                </h1>
              </div>
              <div className="lg:ml-2 shrink-0">
                <ToggleSwitch
                  checked={config.enabled}
                  onChange={(enabled) => onUpdateConfig({ enabled })}
                  label="Activate or deactivate MAHBOOB AI calling assistant"
                />
              </div>
            </div>

            <p className="text-sm sm:text-base text-[#B6C0E0] leading-relaxed">
              {config.enabled
                ? `Your smart AI calling assistant for intelligent ${LANGUAGE_LABELS[config.defaultLanguage]} conversations and call management. ${
                    config.aiDisclosureEnabled
                      ? "Callers are informed they are speaking with AI."
                      : "Caller AI disclosure is currently turned off."
                  }`
                : "Calls will not be routed to MAHBOOB AI until you turn it back on."}
            </p>

            {/* Activation scope segmented buttons */}
            <div className="space-y-2">
              <div
                className="inline-flex w-full sm:w-auto items-center gap-1 p-1 rounded-xl bg-[#070B1D]/85 border border-indigo-300/15"
                role="tablist"
                aria-label="Call activation scope"
              >
                {SCOPE_OPTIONS.map((opt) => {
                  const selected = config.activationScope === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => onUpdateConfig({ activationScope: opt.id })}
                      className={`flex-1 sm:flex-none min-h-[40px] px-4 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selected
                          ? "bg-gradient-to-r from-blue-500 to-violet-500 text-white shadow-sm"
                          : "text-[#9FAAD0] hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-[#8D99C2]">{activeScopeHint}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onQuickSimulateCaller(undefined, true)}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-xl bg-gradient-to-r from-blue-500 to-violet-500 hover:from-blue-400 hover:to-violet-400 text-white text-sm font-semibold shadow-[0_12px_30px_-8px_rgba(99,102,241,0.65)] transition-all active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PhoneIncoming className="w-4 h-4" />
                <span>Incoming Call Test</span>
              </button>
              <button
                type="button"
                onClick={() => onQuickSimulateCaller(undefined, false)}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-[#131B3C]/85 hover:bg-[#19234D] border border-indigo-300/20 text-[#E5ECFF] text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PhoneCall className="w-4 h-4 text-blue-300" />
                <span>Open Call Console</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center lg:pr-4 pt-2 lg:pt-0">
            <VoiceOrb
              state={config.enabled ? "idle" : "paused"}
              size="lg"
              onClick={() => onQuickSimulateCaller(undefined, true)}
              ariaLabel="Trigger simulated incoming call"
            />
            <span className="mt-3 text-xs text-[#9FAAD0]">
              {config.enabled ? "Tap orb to preview an incoming AI-answered call" : "Assistant paused"}
            </span>
          </div>
        </div>
      </section>

      {/* Live microphone permission & test control */}
      <MicPermissionCard />

      {/* Contact Search + Voice Commands + AI Chat quick hub */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-6 p-4 sm:p-5 rounded-2xl bg-[#0D132B] border border-indigo-400/15 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#7D8AB4] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={contactQuery}
              onChange={(e) => setContactQuery(e.target.value)}
              placeholder="Search contact by name or phone number..."
              className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-[#070B1D] border border-indigo-400/20 text-sm text-white placeholder:text-[#6E7BA6] focus:outline-none focus:border-blue-400"
            />
          </div>

          {contactQuery.trim() ? (
            matchedContacts.length > 0 ? (
              <div className="divide-y divide-indigo-400/10 rounded-xl bg-[#070B1D] border border-indigo-400/15 overflow-hidden">
                {matchedContacts.slice(0, 4).map((rule) => (
                  <div
                    key={rule.id}
                    className="flex items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{rule.name}</p>
                      <p className="text-xs font-mono text-[#8D99C2] tabular-nums truncate">
                        {maskPhone(rule.phone, config.maskPhoneNumbers)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRequestSmartCall(rule.name, rule.phone, rule)}
                      className="min-h-[38px] px-3.5 rounded-lg bg-gradient-to-r from-blue-500 to-violet-500 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Call
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#8D99C2] px-1">
                No saved contact matches “{contactQuery}”.{" "}
                <button
                  type="button"
                  onClick={() => onNavigate("numbers")}
                  className="text-blue-300 hover:underline cursor-pointer"
                >
                  Add number in Numbers
                </button>
              </p>
            )
          ) : (
            <p className="text-xs text-[#8D99C2] px-1">
              Type a contact name to search and start a permission-confirmed call.
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenVoiceCommand}
          className="lg:col-span-3 text-left p-5 rounded-2xl bg-[#0D132B] hover:bg-[#131C40] border border-blue-400/20 flex flex-col justify-between gap-3 transition-colors cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-blue-300 flex items-center justify-center">
            <Mic className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">Voice Commands</p>
            <p className="text-xs text-[#8D99C2] mt-0.5">
              Speak in Hindi or English to control the app
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("chat")}
          className="lg:col-span-3 text-left p-5 rounded-2xl bg-[#0D132B] hover:bg-[#131C40] border border-violet-400/20 flex flex-col justify-between gap-3 transition-colors cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl bg-violet-500/15 text-violet-300 flex items-center justify-center">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-white">AI Chat</p>
            <p className="text-xs text-[#8D99C2] mt-0.5">
              Ask questions in Hindi or English anytime
            </p>
          </div>
        </button>
      </section>

      {/* Honest prototype telephony notice */}
      <button
        type="button"
        onClick={() => onNavigate("settings", "android")}
        className="w-full text-left flex items-start sm:items-center justify-between gap-4 p-4 rounded-2xl bg-[#0D132B] hover:bg-[#111938] border border-blue-400/20 transition-colors cursor-pointer"
      >
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-blue-500/15 text-blue-300 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
            <Info className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-white">
              Honest Prototype — Real SIM Answering & Auto WhatsApp Require Native Setup
            </p>
            <p className="text-xs text-[#9FAAD0] mt-0.5 leading-relaxed">
              Live Hindi conversation, text transcripts, and pre-filled WhatsApp report drafts work right now. Real SIM answering needs Android call permissions; background WhatsApp sending needs Meta Cloud API.
            </p>
          </div>
        </div>
        <span className="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-blue-300 whitespace-nowrap shrink-0">
          <span>Setup Guide</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </span>
      </button>

      {/* 3-column summary row */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-[#0D132B] border border-indigo-400/15">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#9FAAD0]">Selected AI Numbers</span>
            <Users className="w-4 h-4 text-blue-400" />
          </div>
          <p className="mt-3 text-3xl font-bold text-white tabular-nums">{activeNumbersCount}</p>
          <p className="mt-1 text-xs text-[#808DB8]">
            {phoneRules.length} total rules saved locally
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-[#0D132B] border border-indigo-400/15">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#9FAAD0]">Conversation Language</span>
            <Languages className="w-4 h-4 text-violet-400" />
          </div>
          <p className="mt-3 text-2xl sm:text-3xl font-bold text-white truncate">
            {config.defaultLanguage === "auto"
              ? "EN / HI"
              : config.defaultLanguage === "hi"
                ? "हिन्दी"
                : "English"}
          </p>
          <p className="mt-1 text-xs text-[#808DB8]">
            Voice: {config.voiceName} · {config.voiceOutputEnabled ? "Speech On" : "Text Only"}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate("settings", "whatsapp")}
          className="text-left p-5 rounded-2xl bg-[#0D132B] hover:bg-[#111938] border border-indigo-400/15 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#9FAAD0]">WhatsApp Reports</span>
            <MessageCircle className="w-4 h-4 text-indigo-300" />
          </div>
          <p className="mt-3 text-2xl sm:text-3xl font-bold text-white">
            {whatsappReady ? "Configured" : "Set Number"}
          </p>
          <p className="mt-1 text-xs text-[#808DB8] tabular-nums truncate">
            {whatsappReady
              ? maskPhone(config.whatsappNumber, config.maskPhoneNumbers)
              : "Tap to add your WhatsApp number"}
          </p>
        </button>
      </section>

      {/* Two-column desktop split: Selected numbers & recent history */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Selected numbers preview */}
        <div className="flex flex-col rounded-2xl bg-[#0D132B] border border-indigo-400/15 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-indigo-400/10">
            <h2 className="text-base font-semibold text-white">Selected Numbers</h2>
            <button
              type="button"
              onClick={() => onNavigate("numbers")}
              className="text-xs font-medium text-blue-300 hover:text-blue-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Manage all
            </button>
          </div>

          {topRules.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-10">
              <div className="w-11 h-11 rounded-2xl bg-indigo-500/15 text-indigo-300 flex items-center justify-center mb-3">
                <Smartphone className="w-5 h-5" />
              </div>
              <p className="text-sm font-medium text-white">No phone numbers selected yet</p>
              <p className="text-xs text-[#8D99C2] mt-1 max-w-xs">
                Choose specific contacts or numbers for AI auto-handling, custom scripts, or bypass rules.
              </p>
              <button
                type="button"
                onClick={() => onNavigate("numbers")}
                className="mt-4 min-h-[44px] px-4 rounded-xl bg-[#162048] hover:bg-[#1E2B5E] text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Add Phone Number
              </button>
            </div>
          ) : (
            <div className="divide-y divide-indigo-400/10 flex-1">
              {topRules.map((rule) => (
                <div
                  key={rule.id}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 min-h-[64px]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{rule.name}</p>
                    <p className="text-xs text-[#8D99C2] tabular-nums truncate mt-0.5">
                      {maskPhone(rule.phone, config.maskPhoneNumbers)} · {RULE_ACTION_LABELS[rule.rule]} · {rule.enabled ? "On" : "Off"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onQuickSimulateCaller(rule)}
                    className="min-h-[40px] px-3 rounded-lg text-xs font-medium text-blue-300 hover:bg-blue-500/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Simulate
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent calls preview */}
        <div className="flex flex-col rounded-2xl bg-[#0D132B] border border-indigo-400/15 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-indigo-400/10">
            <h2 className="text-base font-semibold text-white">Recent Calls</h2>
            <button
              type="button"
              onClick={() => onNavigate("history")}
              className="text-xs font-medium text-violet-300 hover:text-violet-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              View history
            </button>
          </div>

          {recentCalls.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-10">
              <div className="w-11 h-11 rounded-2xl bg-violet-500/15 text-violet-300 flex items-center justify-center mb-3">
                <History className="w-5 h-5" />
              </div>
              <p className="text-sm font-medium text-white">No simulated calls yet</p>
              <p className="text-xs text-[#8D99C2] mt-1 max-w-xs">
                Run a live voice or text test call in Hindi or English to see transcripts and AI summaries here.
              </p>
              <button
                type="button"
                onClick={() => onQuickSimulateCaller()}
                className="mt-4 min-h-[44px] px-4 rounded-xl bg-[#162048] hover:bg-[#1E2B5E] text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start First Test Call
              </button>
            </div>
          ) : (
            <div className="divide-y divide-indigo-400/10 flex-1">
              {recentCalls.map((call) => (
                <button
                  key={call.id}
                  type="button"
                  onClick={() => onNavigate("history")}
                  className="w-full text-left flex items-center justify-between gap-3 px-5 py-3.5 min-h-[68px] hover:bg-indigo-500/5 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">
                      {call.callerName}
                      {call.urgent ? " · Urgent" : ""}
                    </p>
                    <p className="text-xs text-[#9FAAD0] truncate mt-0.5">{call.summary}</p>
                    <p className="text-[11px] text-[#7D8AB4] tabular-nums mt-0.5">
                      {formatRelativeDate(call.startedAt)} · {formatDuration(call.durationSec)} ·{" "}
                      {call.detectedLanguages.join(", ") || call.languageMode.toUpperCase()}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#7D8AB4] shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
