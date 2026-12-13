/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from "react";
import {
  History,
  Home,
  MessageSquare,
  Mic,
  PhoneCall,
  Settings,
  Smartphone,
  Users,
} from "lucide-react";
import {
  type AppTab,
  type AssistantConfig,
  type CallRecord,
  type ChatMessage,
  type LanguageMode,
  type PhoneRule,
  type SettingsSubTab,
  type VoiceCommandResult,
} from "./types";
import {
  DEFAULT_CONFIG,
  loadCallHistory,
  loadChatHistory,
  loadConfig,
  loadPhoneRules,
  saveCallHistory,
  saveChatHistory,
  saveConfig,
  savePhoneRules,
  wipeAllLocalData,
} from "./lib/storage";
import { HomeView } from "./components/HomeView";
import { NumbersView } from "./components/NumbersView";
import { ChatView } from "./components/ChatView";
import { CallSimulatorView } from "./components/CallSimulatorView";
import { HistoryView } from "./components/HistoryView";
import { SettingsView } from "./components/SettingsView";
import { PWAInstallButton } from "./components/PWAInstallButton";
import { VoiceCommandModal } from "./components/VoiceCommandModal";
import { SmartCallConfirmModal } from "./components/SmartCallConfirmModal";
import { useOnlineStatus } from "./hooks/useOnlineStatus";

const DESKTOP_NAV_ITEMS: Array<{ id: AppTab; label: string; icon: typeof Home }> = [
  { id: "home", label: "Home", icon: Home },
  { id: "numbers", label: "Numbers", icon: Users },
  { id: "chat", label: "AI Chat", icon: MessageSquare },
  { id: "simulator", label: "Test Call", icon: PhoneCall },
  { id: "history", label: "History", icon: History },
  { id: "settings", label: "Settings", icon: Settings },
];

const MOBILE_NAV_ITEMS: Array<{ id: AppTab; label: string; icon: typeof Home }> = [
  { id: "home", label: "Home", icon: Home },
  { id: "numbers", label: "Numbers", icon: Users },
  { id: "chat", label: "AI Chat", icon: MessageSquare },
  { id: "simulator", label: "Call", icon: PhoneCall },
  { id: "history", label: "History", icon: History },
];

interface PendingSmartCall {
  name: string;
  phone: string;
  rule?: PhoneRule | null;
}

function BrandMark() {
  return (
    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center shadow-[0_8px_20px_-6px_rgba(99,102,241,0.75)] shrink-0">
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M5 10V14M9 6V18M13 8V16M17 4V20M21 10V14"
          stroke="white"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>("home");
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>("responses");
  const [settingsKey, setSettingsKey] = useState(0);

  const [config, setConfig] = useState<AssistantConfig>(() => loadConfig());
  const [phoneRules, setPhoneRules] = useState<PhoneRule[]>(() => loadPhoneRules());
  const [callHistory, setCallHistory] = useState<CallRecord[]>(() =>
    loadCallHistory(loadConfig().retentionDays)
  );
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => loadChatHistory());
  const [pendingChatPrompt, setPendingChatPrompt] = useState<string | null>(null);
  const [numbersSearch, setNumbersSearch] = useState("");
  const [simCaller, setSimCaller] = useState<PhoneRule | null>(null);
  const [autoRingIncoming, setAutoRingIncoming] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [pendingSmartCall, setPendingSmartCall] = useState<PendingSmartCall | null>(null);
  const isOnline = useOnlineStatus();

  useEffect(() => {
    saveConfig(config);
  }, [config]);

  useEffect(() => {
    savePhoneRules(phoneRules);
  }, [phoneRules]);

  useEffect(() => {
    saveCallHistory(callHistory);
  }, [callHistory]);

  useEffect(() => {
    saveChatHistory(chatMessages);
  }, [chatMessages]);

  function handleNavigate(tab: AppTab, sub?: SettingsSubTab) {
    if (tab === "settings" && sub) {
      setSettingsSubTab(sub);
      setSettingsKey((k) => k + 1);
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleUpdateConfig(partial: Partial<AssistantConfig>) {
    setConfig((prev) => ({ ...prev, ...partial }));
  }

  function handleSaveRule(rule: PhoneRule) {
    setPhoneRules((prev) => {
      const idx = prev.findIndex((item) => item.id === rule.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = rule;
        return next;
      }
      return [rule, ...prev];
    });
  }

  function handleDeleteRule(id: string) {
    setPhoneRules((prev) => prev.filter((item) => item.id !== id));
    if (simCaller?.id === id) setSimCaller(null);
  }

  function handleToggleRule(id: string, enabled: boolean) {
    setPhoneRules((prev) =>
      prev.map((item) => (item.id === id ? { ...item, enabled } : item))
    );
  }

  function handleQuickSimulate(rule?: PhoneRule, autoRing = false) {
    setSimCaller(rule ?? null);
    setAutoRingIncoming(autoRing);
    handleNavigate("simulator");
  }

  function handleRequestSmartCall(name: string, phone: string, rule?: PhoneRule | null) {
    setPendingSmartCall({ name, phone, rule });
  }

  function handleSaveCallRecord(record: CallRecord) {
    setCallHistory((prev) => [record, ...prev]);
  }

  function handleDeleteCallRecord(id: string) {
    setCallHistory((prev) => prev.filter((r) => r.id !== id));
  }

  function handleClearHistory() {
    setCallHistory([]);
  }

  function handleWipeAllData() {
    wipeAllLocalData();
    setConfig(DEFAULT_CONFIG);
    setPhoneRules([]);
    setCallHistory([]);
    setChatMessages([]);
    setSimCaller(null);
    setNumbersSearch("");
  }

  function handleExecuteVoiceCommand(result: VoiceCommandResult) {
    switch (result.action) {
      case "navigate": {
        const allowedTabs = new Set<AppTab>([
          "home",
          "numbers",
          "chat",
          "simulator",
          "history",
          "settings",
        ]);
        const tab = allowedTabs.has(result.targetTab as AppTab)
          ? (result.targetTab as AppTab)
          : "home";
        const sub =
          result.settingsSubTab === "responses" ||
          result.settingsSubTab === "whatsapp" ||
          result.settingsSubTab === "privacy" ||
          result.settingsSubTab === "android"
            ? result.settingsSubTab
            : undefined;
        handleNavigate(tab, sub);
        break;
      }
      case "search_contact": {
        setNumbersSearch(result.searchQuery || "");
        handleNavigate("numbers");
        break;
      }
      case "call_contact": {
        const nameQuery = (result.contactName || "").trim().toLowerCase();
        const matched = phoneRules.find(
          (r) =>
            r.name.toLowerCase().includes(nameQuery) ||
            (result.contactPhone && r.phone === result.contactPhone)
        );
        handleRequestSmartCall(
          matched?.name || result.contactName || "Caller",
          matched?.phone || result.contactPhone || "",
          matched || null
        );
        break;
      }
      case "toggle_assistant": {
        if (typeof result.assistantEnabled === "boolean") {
          handleUpdateConfig({ enabled: result.assistantEnabled });
        }
        break;
      }
      case "set_language": {
        if (
          result.languageMode === "hi" ||
          result.languageMode === "en" ||
          result.languageMode === "auto"
        ) {
          handleUpdateConfig({ defaultLanguage: result.languageMode as LanguageMode });
        }
        break;
      }
      case "open_incoming_test": {
        handleQuickSimulate(undefined, true);
        break;
      }
      case "open_chat_with_query": {
        if (result.chatPrompt) {
          setPendingChatPrompt(result.chatPrompt);
        }
        handleNavigate("chat");
        break;
      }
      default:
        break;
    }
  }

  return (
    <div className="min-h-screen bg-[#060816] text-[#F1F5FF] flex flex-col lg:flex-row">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-[#080C1F] border-r border-indigo-400/15 z-30">
        <div className="px-6 py-6 flex items-center gap-3">
          <BrandMark />
          <div className="min-w-0">
            <p className="text-sm font-bold text-white leading-tight truncate font-display">
              MAHBOOB AI
            </p>
            <p className="text-[11px] text-[#8D99C2] truncate">Smart Calling Assistant</p>
          </div>
        </div>

        <div className="px-3 pb-3">
          <button
            type="button"
            onClick={() => setVoiceModalOpen(true)}
            className="w-full flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-blue-500/20 to-violet-500/20 hover:from-blue-500/30 hover:to-violet-500/30 border border-blue-400/30 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Mic className="w-4 h-4 text-blue-300" />
            <span>Voice Command</span>
          </button>
        </div>

        <nav className="flex-1 px-3 space-y-1 overflow-y-auto" aria-label="Main navigation">
          {DESKTOP_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 min-h-[44px] rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-gradient-to-r from-blue-500/20 to-violet-500/20 text-white border border-indigo-400/25"
                    : "text-[#9FAAD0] hover:text-white hover:bg-indigo-500/10 border border-transparent"
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? "text-blue-300" : ""}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-indigo-400/10 space-y-2.5">
          <div className="p-3 rounded-xl bg-[#0D132B] border border-indigo-400/15 space-y-0.5">
            <p className="text-xs font-medium text-white">
              {config.enabled ? "Assistant Active" : "Assistant Paused"}
            </p>
            <p className="text-[11px] text-[#8D99C2]">
              {config.defaultLanguage === "auto"
                ? "Auto EN / HI"
                : config.defaultLanguage === "hi"
                  ? "Hindi"
                  : "English"}{" "}
              · {config.voiceName}
            </p>
          </div>

          <PWAInstallButton variant="sidebar" />

          <button
            type="button"
            onClick={() => handleNavigate("settings", "android")}
            className="w-full flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium text-blue-300 hover:bg-blue-500/10 transition-colors cursor-pointer"
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Android Telephony Guide</span>
          </button>
        </div>
      </aside>

      {/* Mobile compact sticky top header (56px) */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-3.5 flex items-center justify-between gap-2 bg-[#080C1F]/90 backdrop-blur-md border-b border-indigo-400/15 pt-safe">
        <button
          type="button"
          onClick={() => handleNavigate("home")}
          className="flex items-center gap-2 min-w-0 cursor-pointer"
        >
          <BrandMark />
          <span className="text-sm font-bold text-white truncate font-display whitespace-nowrap">
            MAHBOOB AI
          </span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <PWAInstallButton variant="header" />
          <button
            type="button"
            onClick={() => setVoiceModalOpen(true)}
            aria-label="Open voice commands"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-blue-300 hover:bg-blue-500/15 shrink-0 cursor-pointer"
          >
            <Mic className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => handleNavigate("settings")}
            aria-label="Open settings"
            className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl shrink-0 cursor-pointer ${
              activeTab === "settings" ? "text-white bg-indigo-500/20" : "text-[#9FAAD0] hover:text-white"
            }`}
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main viewport */}
      <main className="flex-1 lg:pl-64 pb-20 lg:pb-6">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8">
          {activeTab === "home" && (
            <HomeView
              config={config}
              phoneRules={phoneRules}
              callHistory={callHistory}
              onUpdateConfig={handleUpdateConfig}
              onNavigate={handleNavigate}
              onQuickSimulateCaller={handleQuickSimulate}
              onRequestSmartCall={handleRequestSmartCall}
              onOpenVoiceCommand={() => setVoiceModalOpen(true)}
            />
          )}

          {activeTab === "numbers" && (
            <NumbersView
              rules={phoneRules}
              maskPhoneNumbers={config.maskPhoneNumbers}
              initialSearch={numbersSearch}
              onSaveRule={handleSaveRule}
              onDeleteRule={handleDeleteRule}
              onToggleRule={handleToggleRule}
              onRequestSmartCall={(rule) => handleRequestSmartCall(rule.name, rule.phone, rule)}
            />
          )}

          {activeTab === "chat" && (
            <ChatView
              config={config}
              messages={chatMessages}
              initialPrompt={pendingChatPrompt}
              onConsumeInitialPrompt={() => setPendingChatPrompt(null)}
              onUpdateMessages={setChatMessages}
              onUpdateConfig={handleUpdateConfig}
            />
          )}

          {activeTab === "simulator" && (
            <CallSimulatorView
              config={config}
              phoneRules={phoneRules}
              preselectedRule={simCaller}
              autoRingIncoming={autoRingIncoming}
              onConsumeAutoRing={() => setAutoRingIncoming(false)}
              onUpdateConfig={handleUpdateConfig}
              onSaveCallRecord={handleSaveCallRecord}
              onOpenAndroidGuide={() => handleNavigate("settings", "android")}
              onOpenWhatsAppSettings={() => handleNavigate("settings", "whatsapp")}
            />
          )}

          {activeTab === "history" && (
            <HistoryView
              records={callHistory}
              config={config}
              onDeleteRecord={handleDeleteCallRecord}
              onClearAll={handleClearHistory}
              onStartTestCall={() => handleQuickSimulate(undefined, true)}
              onOpenWhatsAppSettings={() => handleNavigate("settings", "whatsapp")}
              onRequestSmartCall={(name, phone) => {
                const matched = phoneRules.find((r) => r.phone === phone);
                handleRequestSmartCall(name, phone, matched || null);
              }}
            />
          )}

          {activeTab === "settings" && (
            <SettingsView
              key={settingsKey}
              config={config}
              initialSubTab={settingsSubTab}
              onUpdateConfig={handleUpdateConfig}
              onWipeAllData={handleWipeAllData}
            />
          )}
        </div>
      </main>

      {/* Mobile thumb-zone bottom tab bar (64px) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-[#080C1F]/95 backdrop-blur-md border-t border-indigo-400/15 grid grid-cols-5 items-center"
      >
        {MOBILE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`flex flex-col items-center justify-center min-h-[48px] gap-1 transition-colors cursor-pointer ${
                active ? "text-blue-300" : "text-[#8D99C2]"
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.8} />
              <span className="text-[10px] font-medium leading-none whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Voice Command Modal */}
      {voiceModalOpen && (
        <VoiceCommandModal
          config={config}
          phoneRules={phoneRules}
          onExecuteCommand={handleExecuteVoiceCommand}
          onClose={() => setVoiceModalOpen(false)}
        />
      )}

      {/* Explicit Permission Smart Call Dialog */}
      {pendingSmartCall && (
        <SmartCallConfirmModal
          contactName={pendingSmartCall.name}
          contactPhone={pendingSmartCall.phone}
          maskPhoneNumbers={config.maskPhoneNumbers}
          aiDisclosureEnabled={config.aiDisclosureEnabled}
          onStartAICall={() => {
            const targetRule = pendingSmartCall.rule ?? null;
            setPendingSmartCall(null);
            handleQuickSimulate(targetRule ?? undefined, false);
          }}
          onCancel={() => setPendingSmartCall(null)}
        />
      )}

      {/* Offline mode indicator */}
      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-5 left-4 z-50 px-3.5 py-2 rounded-xl bg-amber-500/95 text-[#060816] text-xs font-semibold shadow-lg"
        >
          Offline mode — saved contacts and call history remain available.
        </div>
      )}
    </div>
  );
}
